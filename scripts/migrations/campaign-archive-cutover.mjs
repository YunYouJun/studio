import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import process from 'node:process'
import { createCampaignArchiveMigrationPlan } from '../../apps/web/server/utils/campaign-archive-migration.ts'

const studioWebRequire = createRequire(new URL('../../apps/web/package.json', import.meta.url))
const cloudbaseModule = studioWebRequire('@cloudbase/js-sdk')
const cloudbase = cloudbaseModule.default ?? cloudbaseModule

const CAMPAIGN_COLLECTION = 'studio_campaigns'
const DRAFT_COLLECTION = 'studio_campaign_drafts'
const ARCHIVE_COLLECTION = 'studio_campaign_archives'
const RECEIPT_COLLECTION = 'studio_receipts'
const PAGE_SIZE = 100

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const backupPath = readArgument('--backup')
const presentedConfirmation = readArgument('--confirmation')
const environment = requiredEnvironment('NUXT_STUDIO_CLOUDBASE_ENV_ID')
const ownerUid = requiredEnvironment('STUDIO_MIGRATION_OWNER_UID')
requiredEnvironment('CLOUDBASE_APIKEY')

if (apply && (!backupPath || !presentedConfirmation))
  fail('Apply mode requires --backup <path> and --confirmation <token>')

const database = cloudbase.init({ env: environment }).database()

if (apply)
  await applyBackup(resolve(backupPath))
else
  await createPreview()

// The CloudBase SDK keeps transport handles alive after all awaited work has
// completed. Exit explicitly so CI and operator shells receive the real result.
process.exit(0)

async function createPreview() {
  await assertTargetCollectionsExist()
  const input = await readLiveInput()
  const plan = createCampaignArchiveMigrationPlan(
    input.campaigns.map(stripStorageFields),
    input.receipts.map(stripStorageFields),
  )
  const createdAt = new Date().toISOString()
  const snapshotHash = hashJson(input)
  const artifact = {
    schemaVersion: 1,
    createdAt,
    environment,
    ownerUid,
    snapshotHash,
    confirmation: confirmationToken(snapshotHash),
    input,
    plan,
  }
  const outputDirectory = resolve('.studio/backups')
  await mkdir(outputDirectory, { recursive: true })
  const outputPath = resolve(outputDirectory, `campaign-archive-cutover-${createdAt.replaceAll(':', '-')}.json`)
  await writeFile(outputPath, `${JSON.stringify(artifact, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
  console.log(JSON.stringify({
    mode: 'preview',
    backupPath: outputPath,
    confirmation: artifact.confirmation,
    snapshotHash,
    summary: plan.summary,
  }, null, 2))
}

async function applyBackup(path) {
  await assertTargetCollectionsExist()
  const artifact = JSON.parse(await readFile(path, 'utf8'))
  if (artifact.schemaVersion !== 1 || artifact.environment !== environment || artifact.ownerUid !== ownerUid)
    fail('Backup identity does not match this migration environment and owner')
  if (hashJson(artifact.input) !== artifact.snapshotHash)
    fail('Backup content hash is invalid')
  const expectedConfirmation = confirmationToken(artifact.snapshotHash)
  if (presentedConfirmation !== expectedConfirmation || artifact.confirmation !== expectedConfirmation)
    fail('Migration confirmation token is invalid')

  const liveInput = await readLiveInput()
  if (hashJson(liveInput) !== artifact.snapshotHash)
    fail('Live Campaign or receipt input changed after preview; create a fresh backup')

  for (const draft of artifact.plan.drafts) {
    const existing = await database.collection(DRAFT_COLLECTION)
      .where({ campaignId: draft.campaignId, ownerUid })
      .limit(1)
      .get()
    if (existing.data.length) {
      const current = stripStorageFields(existing.data[0])
      if (hashJson(current) !== hashJson(draft))
        fail(`Existing draft differs for Campaign ${draft.campaignId}`)
      continue
    }
    const result = await database.collection(DRAFT_COLLECTION).add({ ...draft, ownerUid })
    assertWriteSucceeded(result, `create draft ${draft.campaignId}`)
    const verification = await database.collection(DRAFT_COLLECTION)
      .where({ campaignId: draft.campaignId, ownerUid })
      .limit(1)
      .get()
    if (verification.data.length !== 1 || hashJson(stripStorageFields(verification.data[0])) !== hashJson(draft))
      fail(`Draft verification failed for Campaign ${draft.campaignId}`)
  }

  const deletionIds = new Set(artifact.plan.deletionCandidateReceiptIds)
  const deletionDocuments = liveInput.receipts.filter(receipt => deletionIds.has(receipt.id))
  for (const receipt of deletionDocuments) {
    const result = await database.collection(RECEIPT_COLLECTION).doc(receipt._id).remove()
    assertWriteSucceeded(result, `delete receipt ${receipt.id}`)
    if (result.deleted !== 1)
      fail(`delete receipt ${receipt.id} did not delete exactly one document`)
  }

  console.log(JSON.stringify({
    mode: 'apply',
    snapshotHash: artifact.snapshotHash,
    draftsCreatedOrVerified: artifact.plan.drafts.length,
    receiptsDeleted: deletionDocuments.length,
  }, null, 2))
}

async function assertTargetCollectionsExist() {
  for (const name of [DRAFT_COLLECTION, ARCHIVE_COLLECTION]) {
    try {
      await database.collection(name).limit(1).get()
    }
    catch {
      fail(`Required collection is unavailable: ${name}`)
    }
  }
}

async function readLiveInput() {
  const [campaigns, receipts] = await Promise.all([
    listOwnedDocuments(CAMPAIGN_COLLECTION),
    listOwnedDocuments(RECEIPT_COLLECTION),
  ])
  return {
    campaigns: sortDocuments(campaigns),
    receipts: sortDocuments(receipts),
  }
}

async function listOwnedDocuments(collectionName) {
  const documents = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await database.collection(collectionName)
      .where({ ownerUid })
      .skip(offset)
      .limit(PAGE_SIZE)
      .get()
    documents.push(...result.data)
    if (result.data.length < PAGE_SIZE)
      return documents
  }
}

function sortDocuments(documents) {
  return [...documents].sort((left, right) => String(left._id).localeCompare(String(right._id)))
}

function stripStorageFields(document) {
  const { _id, ownerUid: _ownerUid, ...value } = document
  return value
}

function hashJson(value) {
  return createHash('sha256').update(stableJson(value)).digest('hex')
}

function stableJson(value) {
  if (Array.isArray(value))
    return `[${value.map(stableJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function confirmationToken(snapshotHash) {
  return `APPLY-${snapshotHash.slice(0, 16).toUpperCase()}`
}

function readArgument(name) {
  const index = args.indexOf(name)
  return index === -1 ? '' : String(args[index + 1] || '')
}

function requiredEnvironment(name) {
  const value = String(process.env[name] || '').trim()
  if (!value)
    fail(`Missing required environment variable: ${name}`)
  return value
}

function assertWriteSucceeded(result, action) {
  if (result?.code)
    fail(`${action} failed: ${result.message || result.code}`)
}

function fail(message) {
  console.error(message)
  process.exit(1)
}
