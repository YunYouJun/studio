import type {
  CampaignContentRef,
  CampaignWorkspace,
} from '@yunyoujun/studio-core'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { encodeCampaignWorkspace } from '@yunyoujun/studio-core'
import {
  createCampaignGitMigrationPlan,
  createMigratedCampaignControl,
  validateLegacyArchiveBindings,
} from '../../apps/web/server/utils/campaign-git-migration'
import { LocalGitWorkspaceStore } from '../../apps/web/server/utils/local-git-workspace'
import { campaignArchiveRecordSchema, campaignControlRecordSchema } from '../../apps/web/server/utils/studio-schemas'

const studioWebRequire = createRequire(new URL('../../apps/web/package.json', import.meta.url))
const cloudbaseModule = studioWebRequire('@cloudbase/js-sdk')
const cloudbase = cloudbaseModule.default ?? cloudbaseModule
const execFileAsync = promisify(execFile)

const ARCHIVE_COLLECTION = 'studio_campaign_archives'
const CAMPAIGN_COLLECTION = 'studio_campaigns'
const DRAFT_COLLECTION = 'studio_campaign_drafts'
const PAGE_SIZE = 100
const BACKUP_SCHEMA_VERSION = 2

interface StoredDocument extends Record<string, unknown> {
  _id: string
  ownerUid: string
}

interface MigrationSnapshot {
  archives: StoredDocument[]
  campaigns: StoredDocument[]
  drafts: StoredDocument[]
}

interface CutoverArtifact {
  branch: string
  confirmation: string
  createdAt: string
  environment: string
  input: MigrationSnapshot
  mode: 'cleanup' | 'cutover'
  ownerUid: string
  repository: string
  schemaVersion: typeof BACKUP_SCHEMA_VERSION
  snapshotHash: string
  summary: Record<string, number>
}

interface DatabaseResult {
  code?: string | number
  data: StoredDocument[]
  deleted?: number
  message?: string
  total?: number
  updated?: number
}

interface DatabaseQuery {
  count: () => Promise<DatabaseResult>
  get: () => Promise<DatabaseResult>
  limit: (size: number) => DatabaseQuery
  remove: () => Promise<DatabaseResult>
  skip: (offset: number) => DatabaseQuery
  update: (value: Record<string, unknown>) => Promise<DatabaseResult>
  where: (query: Record<string, unknown>) => DatabaseQuery
}

interface CloudbaseDatabase {
  collection: (name: string) => DatabaseQuery
  command: { remove: () => unknown }
}

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const cleanup = args.includes('--cleanup')
const push = args.includes('--push')
const writeFreezeConfirmed = args.includes('--write-freeze-confirmed')
const backupPath = readArgument('--backup')
const presentedConfirmation = readArgument('--confirmation')
const branch = readArgument('--branch') || 'main'
const repository = readArgument('--repository')
const repositoryPath = readArgument('--repository-path')

loadOperatorEnvironment()
const environment = requiredEnvironment('NUXT_STUDIO_CLOUDBASE_ENV_ID')
const ownerUid = requiredEnvironment('STUDIO_MIGRATION_OWNER_UID')
requiredEnvironment('CLOUDBASE_APIKEY')
if (!repository || !/^[\w.-]+\/[\w.-]+$/u.test(repository))
  fail('Provide --repository <owner/name> for the canonical private GitHub content repository')
if (!repositoryPath)
  fail('Provide --repository-path <path> for its local Git checkout')
if (apply && (!backupPath || !presentedConfirmation))
  fail('Apply mode requires --backup <path> and --confirmation <token>')
if (apply && !writeFreezeConfirmed)
  fail('Apply mode requires --write-freeze-confirmed after Studio writes have been frozen')
if (apply && !cleanup && !push)
  fail('Cutover apply requires --push so CloudBase never points at an unpushed commit')

const database = cloudbase.init({ env: environment }).database() as CloudbaseDatabase
const workspaceStore = new LocalGitWorkspaceStore({ branch, repositoryPath: resolve(repositoryPath) })

if (apply)
  await applyArtifact(resolve(backupPath))
else
  await createPreview()

// The CloudBase SDK keeps transport handles alive after awaited work completes.
process.exit(0)

async function createPreview(): Promise<void> {
  await assertTargetCollectionsExist()
  await assertRepositoryReady()
  const input = await readLiveInput()
  const summary = cleanup
    ? await validateCleanupInput(input)
    : await createCutoverSummary(input)
  const createdAt = new Date().toISOString()
  const snapshotHash = hashJson(input)
  const artifact: CutoverArtifact = {
    branch,
    confirmation: confirmationToken(cleanup ? 'CLEANUP' : 'CUTOVER', snapshotHash),
    createdAt,
    environment,
    input,
    mode: cleanup ? 'cleanup' : 'cutover',
    ownerUid,
    repository,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    snapshotHash,
    summary,
  }
  const outputPath = await writeArtifact(
    artifact,
    `campaign-git-${artifact.mode}-${createdAt.replaceAll(':', '-')}.json`,
  )
  print({
    backupPath: outputPath,
    confirmation: artifact.confirmation,
    mode: `${artifact.mode}-preview`,
    snapshotHash,
    summary,
  })
}

async function applyArtifact(path: string): Promise<void> {
  await assertTargetCollectionsExist()
  const artifact = JSON.parse(await readFile(path, 'utf8')) as CutoverArtifact
  assertArtifactIdentity(artifact)
  const liveInput = await readLiveInput()
  if (hashJson(liveInput) !== artifact.snapshotHash)
    fail('Live Campaign, archive or draft input changed after preview; create a fresh backup')
  await assertRepositoryReady()
  if (artifact.mode === 'cleanup')
    await applyCleanup(artifact, liveInput)
  else
    await applyCutover(artifact, liveInput)
}

async function applyCutover(artifact: CutoverArtifact, input: MigrationSnapshot): Promise<void> {
  const plan = createCampaignGitMigrationPlan(input.campaigns, input.drafts)
  const archiveBindings = validateLegacyArchiveBindings(plan, input.archives)
  await validateExistingArchiveRefs(input.archives)
  const contentRefs = new Map<string, CampaignContentRef>()

  for (const item of plan.campaigns) {
    const sourceDocument = input.campaigns.find(document => document._id === item.sourceDocumentId)
    const existingContentRef = parseExistingContentRef(sourceDocument?.contentRef)
    const revision = await checkpointWorkspace(item.workspace, existingContentRef)
    contentRefs.set(item.campaign.id, {
      ...revision,
      branch,
      repository,
    })
  }

  await workspaceStore.push()
  const pushedStatus = await workspaceStore.getSyncStatus({ fetch: true })
  if (pushedStatus.ahead || pushedStatus.behind || pushedStatus.diverged)
    fail('Git checkout and canonical remote are not aligned after push')

  for (const item of plan.campaigns) {
    const contentRef = contentRefs.get(item.campaign.id)
    if (!contentRef)
      fail(`Migration lost the Git content reference for Campaign ${item.campaign.id}`)
    const control = createMigratedCampaignControl(item.campaign, contentRef)
    const result = await database.collection(CAMPAIGN_COLLECTION)
      .where({ id: item.campaign.id, ownerUid, revision: item.campaign.revision })
      .update({
        ...control,
        assets: database.command.remove(),
        content: database.command.remove(),
        draftRevision: database.command.remove(),
        ownerUid,
      })
    assertWriteSucceeded(result, `update Campaign control ${item.campaign.id}`)
    const verification = await getOwnedCampaign(item.campaign.id)
    if (!verification)
      fail(`Campaign control verification could not find ${item.campaign.id}`)
    const verified = campaignControlRecordSchema.parse(stripStorageFields(verification))
    if (hashJson(verified) !== hashJson(control))
      fail(`Campaign control verification failed for ${item.campaign.id}`)
    await workspaceStore.read(ownerUid, verified.contentRef)
  }

  for (const binding of archiveBindings) {
    const contentRef = contentRefs.get(binding.campaignId)
    if (!contentRef)
      fail(`Migration lost the archive Git content reference for Campaign ${binding.campaignId}`)
    const result = await database.collection(ARCHIVE_COLLECTION)
      .where({ _id: binding.archiveDocumentId, archiveId: binding.archiveId, ownerUid })
      .update({ contentRef })
    assertWriteSucceeded(result, `bind legacy archive ${binding.archiveId} to Git content`)
    const verification = await getOwnedArchive(binding.archiveId)
    if (!verification)
      fail(`Legacy archive verification could not find ${binding.archiveId}`)
    const verified = campaignArchiveRecordSchema.parse(stripStorageFields(verification))
    if (hashJson(verified.contentRef) !== hashJson(contentRef))
      fail(`Legacy archive Git binding verification failed for ${binding.archiveId}`)
  }

  const receipt = {
    appliedAt: new Date().toISOString(),
    branch,
    campaignCount: plan.summary.campaignCount,
    environment,
    legacyArchivesBound: archiveBindings.length,
    mode: 'cutover-applied',
    ownerUid,
    repository,
    snapshotHash: artifact.snapshotHash,
  }
  const receiptPath = await writeArtifact(receipt, `campaign-git-cutover-receipt-${Date.now()}.json`)
  print({ ...receipt, receiptPath })
}

async function applyCleanup(artifact: CutoverArtifact, input: MigrationSnapshot): Promise<void> {
  const summary = await validateCleanupInput(input)
  for (const draft of input.drafts) {
    const result = await database.collection(DRAFT_COLLECTION).where({ _id: draft._id, ownerUid }).remove()
    assertWriteSucceeded(result, `delete legacy draft ${String(draft.campaignId || draft._id)}`)
    if (result.deleted !== undefined && result.deleted !== 1)
      fail(`Legacy draft ${String(draft.campaignId || draft._id)} was not deleted exactly once`)
  }
  const remainingOwnedDrafts = await listOwnedDocuments(DRAFT_COLLECTION)
  if (remainingOwnedDrafts.length)
    fail('Legacy Campaign draft cleanup verification found remaining owned documents')
  const totalResult = await database.collection(DRAFT_COLLECTION).count()
  assertWriteSucceeded(totalResult, 'count remaining legacy drafts')
  const remainingCollectionDocuments = Number(totalResult.total ?? 0)
  const receipt = {
    appliedAt: new Date().toISOString(),
    deletedDrafts: input.drafts.length,
    environment,
    manualCollectionCleanup: remainingCollectionDocuments === 0
      ? {
          collection: DRAFT_COLLECTION,
          index: 'owner_campaign_unique',
          reason: 'The data SDK cannot delete collection/index DDL; remove both in the CloudBase console.',
        }
      : undefined,
    mode: 'cleanup-applied',
    ownerUid,
    remainingCollectionDocuments,
    snapshotHash: artifact.snapshotHash,
    verifiedCampaigns: summary.campaignCount,
  }
  const receiptPath = await writeArtifact(receipt, `campaign-git-cleanup-receipt-${Date.now()}.json`)
  print({ ...receipt, receiptPath })
}

async function checkpointWorkspace(
  workspace: CampaignWorkspace,
  existingContentRef: CampaignContentRef | undefined,
): Promise<CampaignContentRef> {
  try {
    const head = await workspaceStore.readHead(ownerUid, workspace.campaignId)
    if (hashJson(encodeCampaignWorkspace(head.workspace)) === hashJson(encodeCampaignWorkspace(workspace)))
      return head.contentRef
    if (!existingContentRef)
      fail(`Git already contains different untracked content for Campaign ${workspace.campaignId}`)
  }
  catch (cause) {
    if (existingContentRef)
      throw cause
  }
  const revision = await workspaceStore.checkpoint({
    ...(existingContentRef ? { expectedContentRef: existingContentRef } : {}),
    message: `feat(content): migrate ${workspace.campaignId} workspace`,
    ownerUid,
    workspace,
  })
  return revision.contentRef
}

async function validateCleanupInput(input: MigrationSnapshot): Promise<Record<string, number>> {
  const seenCampaignIds = new Set<string>()
  for (const document of input.campaigns) {
    const control = campaignControlRecordSchema.parse(stripStorageFields(document))
    if (seenCampaignIds.has(control.id))
      fail(`Cleanup input contains duplicate Campaign ${control.id}`)
    seenCampaignIds.add(control.id)
    const revision = await workspaceStore.read(ownerUid, control.contentRef)
    if (revision.workspace.campaignId !== control.id)
      fail(`Git workspace identity mismatch for Campaign ${control.id}`)
  }
  for (const draft of input.drafts) {
    if (!seenCampaignIds.has(String(draft.campaignId || '')))
      fail(`Cleanup input contains orphan draft ${String(draft.campaignId || draft._id)}`)
  }
  for (const document of input.archives) {
    const archive = campaignArchiveRecordSchema.parse(stripStorageFields(document))
    await workspaceStore.read(ownerUid, archive.contentRef)
  }
  return {
    archiveCount: input.archives.length,
    campaignCount: seenCampaignIds.size,
    draftCount: input.drafts.length,
  }
}

async function assertRepositoryReady(): Promise<void> {
  const status = await workspaceStore.getSyncStatus({ fetch: true })
  if (!status.connected)
    fail('Migration checkout must have an origin remote')
  if (!status.remoteAvailable)
    fail('Migration checkout origin must be reachable')
  if (!status.clean)
    fail('Migration checkout must be clean')
  if (status.ahead || status.behind || status.diverged)
    fail('Migration checkout must be synchronized with its canonical remote before preview/apply')
  const currentBranch = String((await execFileAsync('git', [
    '-C',
    resolve(repositoryPath),
    'branch',
    '--show-current',
  ], { encoding: 'utf8' })).stdout).trim()
  if (currentBranch !== branch)
    fail(`Migration checkout must be on branch ${branch}`)
  const remoteUrl = String((await execFileAsync('git', [
    '-C',
    resolve(repositoryPath),
    'remote',
    'get-url',
    'origin',
  ], { encoding: 'utf8' })).stdout).trim()
  if (!remoteMatchesRepository(remoteUrl, repository))
    fail(`Origin remote does not match ${repository}`)
}

async function assertTargetCollectionsExist(): Promise<void> {
  for (const name of [ARCHIVE_COLLECTION, CAMPAIGN_COLLECTION, DRAFT_COLLECTION]) {
    try {
      await database.collection(name).limit(1).get()
    }
    catch {
      fail(`Required collection is unavailable: ${name}`)
    }
  }
}

async function readLiveInput(): Promise<MigrationSnapshot> {
  const [archives, campaigns, drafts] = await Promise.all([
    listOwnedDocuments(ARCHIVE_COLLECTION),
    listOwnedDocuments(CAMPAIGN_COLLECTION),
    listOwnedDocuments(DRAFT_COLLECTION),
  ])
  return {
    archives: sortDocuments(archives),
    campaigns: sortDocuments(campaigns),
    drafts: sortDocuments(drafts),
  }
}

async function listOwnedDocuments(collectionName: string): Promise<StoredDocument[]> {
  const documents: StoredDocument[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await database.collection(collectionName)
      .where({ ownerUid })
      .skip(offset)
      .limit(PAGE_SIZE)
      .get()
    assertWriteSucceeded(result, `read ${collectionName}`)
    documents.push(...result.data)
    if (result.data.length < PAGE_SIZE)
      return documents
  }
}

async function getOwnedCampaign(campaignId: string): Promise<StoredDocument | undefined> {
  const result = await database.collection(CAMPAIGN_COLLECTION)
    .where({ id: campaignId, ownerUid })
    .limit(1)
    .get()
  assertWriteSucceeded(result, `read Campaign ${campaignId}`)
  return result.data[0]
}

async function getOwnedArchive(archiveId: string): Promise<StoredDocument | undefined> {
  const result = await database.collection(ARCHIVE_COLLECTION)
    .where({ archiveId, ownerUid })
    .limit(1)
    .get()
  assertWriteSucceeded(result, `read archive ${archiveId}`)
  return result.data[0]
}

async function createCutoverSummary(input: MigrationSnapshot): Promise<Record<string, number>> {
  const plan = createCampaignGitMigrationPlan(input.campaigns, input.drafts)
  const bindings = validateLegacyArchiveBindings(plan, input.archives)
  await validateExistingArchiveRefs(input.archives)
  return {
    ...plan.summary,
    archiveCount: input.archives.length,
    legacyArchiveBindingCount: bindings.length,
  }
}

async function validateExistingArchiveRefs(archiveDocuments: StoredDocument[]): Promise<void> {
  for (const document of archiveDocuments) {
    if (!document.contentRef)
      continue
    const archive = campaignArchiveRecordSchema.parse(stripStorageFields(document))
    await workspaceStore.read(ownerUid, archive.contentRef)
  }
}

function assertArtifactIdentity(artifact: CutoverArtifact): void {
  const expectedMode = cleanup ? 'cleanup' : 'cutover'
  if (
    artifact.schemaVersion !== BACKUP_SCHEMA_VERSION
    || artifact.mode !== expectedMode
    || artifact.environment !== environment
    || artifact.ownerUid !== ownerUid
    || artifact.repository !== repository
    || artifact.branch !== branch
  ) {
    fail('Backup identity does not match this migration mode, environment, owner, or Git repository')
  }
  if (hashJson(artifact.input) !== artifact.snapshotHash)
    fail('Backup content hash is invalid')
  const expectedConfirmation = confirmationToken(cleanup ? 'CLEANUP' : 'CUTOVER', artifact.snapshotHash)
  if (presentedConfirmation !== expectedConfirmation || artifact.confirmation !== expectedConfirmation)
    fail('Migration confirmation token is invalid')
}

function parseExistingContentRef(value: unknown): CampaignContentRef | undefined {
  if (!value || typeof value !== 'object')
    return undefined
  const parsed = value as Partial<CampaignContentRef>
  if (
    parsed.provider !== 'git'
    || typeof parsed.branch !== 'string'
    || typeof parsed.commitSha !== 'string'
    || typeof parsed.path !== 'string'
    || typeof parsed.repository !== 'string'
    || typeof parsed.treeSha !== 'string'
  ) {
    fail('Existing Campaign content reference is invalid')
  }
  return parsed as CampaignContentRef
}

function sortDocuments(documents: StoredDocument[]): StoredDocument[] {
  return [...documents].sort((left, right) => left._id.localeCompare(right._id))
}

function stripStorageFields(document: StoredDocument): Record<string, unknown> {
  const { _id, ownerUid: _ownerUid, ...value } = document
  return value
}

function hashJson(value: unknown): string {
  return createHash('sha256').update(stableJson(value)).digest('hex')
}

function stableJson(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(stableJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function confirmationToken(action: 'CLEANUP' | 'CUTOVER', snapshotHash: string): string {
  return `${action}-${snapshotHash.slice(0, 16).toUpperCase()}`
}

function remoteMatchesRepository(remoteUrl: string, expectedRepository: string): boolean {
  const normalized = remoteUrl
    .replace(/^git@github\.com:/u, '')
    .replace(/^ssh:\/\/git@github\.com\//u, '')
    .replace(/^https:\/\/github\.com\//u, '')
    .replace(/\.git$/u, '')
  return normalized.toLowerCase() === expectedRepository.toLowerCase()
}

async function writeArtifact(value: unknown, filename: string): Promise<string> {
  const outputDirectory = resolve('.studio/backups')
  await mkdir(outputDirectory, { recursive: true })
  const outputPath = resolve(outputDirectory, filename)
  await writeFile(outputPath, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
  return outputPath
}

function readArgument(name: string): string {
  const index = args.indexOf(name)
  return index === -1 ? '' : String(args[index + 1] || '')
}

function loadOperatorEnvironment(): void {
  for (const path of [resolve('.env.local'), resolve('apps/web/.env')]) {
    try {
      process.loadEnvFile(path)
    }
    catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
        continue
      throw error
    }
  }
}

function requiredEnvironment(name: string): string {
  const value = String(process.env[name] || '').trim()
  if (!value)
    fail(`Missing required environment variable: ${name}`)
  return value
}

function assertWriteSucceeded(result: DatabaseResult, action: string): void {
  if (result.code)
    fail(`${action} failed: ${result.message || result.code}`)
}

function print(value: unknown): void {
  console.log(JSON.stringify(value, null, 2))
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}
