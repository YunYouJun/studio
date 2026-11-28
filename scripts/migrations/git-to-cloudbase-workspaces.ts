import type {
  CampaignContentRef,
  CampaignControlRecord,
  CampaignWorkspace,
  CampaignWorkspaceFiles,
} from '@yunyoujun/studio-core'
import type { StudioWorkspaceStorage } from '../../apps/web/server/utils/campaign-workspace-store'
import type {
  BackfillOptions,
  GitRunner,
  LocalBackfillOptions,
  MigrationDatabase,
  StoredDocument,
} from './git-to-cloudbase-workspaces-types'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { composeCampaign, decodeCampaignWorkspace, encodeCampaignWorkspace } from '@yunyoujun/studio-core'
import { CloudBaseCampaignWorkspaceStore } from '../../apps/web/server/utils/cloudbase-workspace'
import { withLocalControlLock } from '../../apps/web/server/utils/local-control-lock'
import { createStorageCampaignWorkspaceStore } from '../../apps/web/server/utils/memory-workspace'
import {
  campaignArchiveRecordSchema,
  campaignControlRecordSchema,
  campaignSchema,
  campaignWorkspaceSchema,
} from '../../apps/web/server/utils/studio-schemas'

const studioWebRequire = createRequire(new URL('../../apps/web/package.json', import.meta.url))
const execFileAsync = promisify(execFile)

const ARCHIVE_COLLECTION = 'studio_campaign_archives'
const CAMPAIGN_COLLECTION = 'studio_campaigns'
const PAGE_SIZE = 100
const COMMIT_SHA_PATTERN = /^[a-f\d]{40}$/u
const TREE_SHA_PATTERN = /^[a-f\d]{40}$/u
const CAMPAIGN_PATH_PATTERN = /^campaigns\/[a-z\d][a-z\d._-]{0,95}$/u

function createDefaultGitRunner(repoPath: string): GitRunner {
  return async (args: string[]) => {
    const { stdout } = await execFileAsync('git', ['-C', repoPath, ...args], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    })
    return stdout
  }
}

function sha1(value: string): string {
  return createHash('sha1').update(value).digest('hex')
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
    throw new Error(`Missing required environment variable: ${name}`)
  return value
}

async function listOwnerDocuments(database: MigrationDatabase, collectionName: string, ownerUid: string): Promise<StoredDocument[]> {
  const items: StoredDocument[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await database
      .collection(collectionName)
      .where({ ownerUid })
      .orderBy('_id', 'asc')
      .skip(offset)
      .limit(PAGE_SIZE)
      .get()
    if (result.code)
      throw new Error(`Failed to list ${collectionName}: ${result.message || result.code}`)
    items.push(...result.data)
    if (result.data.length < PAGE_SIZE)
      return items
  }
}

export async function readPinnedGitWorkspace(
  runGit: GitRunner,
  campaignId: string,
  contentRef: CampaignContentRef,
): Promise<CampaignWorkspace> {
  if (!COMMIT_SHA_PATTERN.test(contentRef.commitSha))
    throw new Error(`Invalid commitSha for ${campaignId}: ${contentRef.commitSha}`)
  if (!TREE_SHA_PATTERN.test(contentRef.treeSha))
    throw new Error(`Invalid treeSha for ${campaignId}: ${contentRef.treeSha}`)
  if (!CAMPAIGN_PATH_PATTERN.test(contentRef.path))
    throw new Error(`Invalid content path for ${campaignId}: ${contentRef.path}`)

  const resolvedTreeSha = (await runGit(['rev-parse', `${contentRef.commitSha}:${contentRef.path}`])).trim()
  if (resolvedTreeSha !== contentRef.treeSha) {
    throw new Error(
      `Git subtree hash mismatch for ${campaignId} at ${contentRef.commitSha}:${contentRef.path} (expected ${contentRef.treeSha}, got ${resolvedTreeSha})`,
    )
  }

  const fileListOutput = await runGit(['ls-tree', '-r', '--name-only', contentRef.commitSha, '--', contentRef.path])
  const paths = fileListOutput.split('\n').map(line => line.trim()).filter(Boolean)
  if (!paths.length)
    throw new Error(`No files found at ${contentRef.commitSha}:${contentRef.path}`)

  const files: CampaignWorkspaceFiles = {}
  for (const filePath of paths)
    files[filePath] = await runGit(['show', `${contentRef.commitSha}:${filePath}`])

  return campaignWorkspaceSchema.parse(decodeCampaignWorkspace(files, campaignId))
}

async function verifyReadableWorkspaces(
  controls: CampaignControlRecord[],
  readSnapshot: (control: CampaignControlRecord) => Promise<void>,
): Promise<void> {
  const broken: string[] = []
  for (const control of controls) {
    try {
      await readSnapshot(control)
    }
    catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      broken.push(`${control.id} (${detail})`)
    }
  }
  if (broken.length > 0)
    throw new Error(`Cutover gate failed: ${broken.length} campaign snapshot(s) could not be resolved: ${broken.join('; ')}`)
}

export async function runWorkspaceBackfill(
  options: BackfillOptions,
  database: MigrationDatabase,
  gitRunnerFactory: (repoPath: string) => GitRunner = createDefaultGitRunner,
) {
  const { apply = false, environment, ownerUid, verifyOnly = false } = options
  const campaignDocs = await listOwnerDocuments(database, CAMPAIGN_COLLECTION, ownerUid)
  const archiveDocs = await listOwnerDocuments(database, ARCHIVE_COLLECTION, ownerUid)

  const invalidArchiveIds: string[] = []
  for (const document of archiveDocs) {
    const { _id, ownerUid: _ownerUid, ...rawArchive } = document
    const parsed = campaignArchiveRecordSchema.safeParse(rawArchive)
    if (!parsed.success)
      invalidArchiveIds.push(String(rawArchive.archiveId ?? _id))
  }
  if (invalidArchiveIds.length > 0)
    throw new Error(`Archive preflight failed; invalid or legacy records missing contentRef: ${invalidArchiveIds.join(', ')}`)

  const controls: CampaignControlRecord[] = []
  const gitControls: CampaignControlRecord[] = []
  for (const document of campaignDocs) {
    const { _id, ownerUid: _ownerUid, ...rawControl } = document
    const control = campaignControlRecordSchema.parse(rawControl)
    controls.push(control)
    if (control.contentRef.provider === 'git')
      gitControls.push(control)
  }

  const workspaceStore = new CloudBaseCampaignWorkspaceStore(database)

  if (verifyOnly) {
    if (gitControls.length > 0)
      throw new Error(`Cutover gate failed: ${gitControls.length} campaign(s) still point to git (${gitControls.map(item => item.id).join(', ')})`)
    await verifyReadableWorkspaces(controls, async (control) => {
      const revision = await workspaceStore.read(ownerUid, control.contentRef)
      const workspace = campaignWorkspaceSchema.parse(revision.workspace)
      campaignSchema.parse(composeCampaign(control, workspace))
    })
    return {
      apply: false,
      environment,
      invalidArchives: 0,
      migrated: [],
      totalArchives: archiveDocs.length,
      totalCampaigns: campaignDocs.length,
      totalGitCampaigns: 0,
      verifyOnly: true,
    }
  }

  if (gitControls.length > 0 && !options.repositoryPath)
    throw new Error('Pass --repository-path <path-to-studio-content-checkout> to backfill remaining git campaigns')

  const runGit = options.repositoryPath ? gitRunnerFactory(resolve(options.repositoryPath)) : undefined
  const gitBackups: Array<{
    campaignId: string
    expectedRevision: number
    expectedTreeSha: string
    sourceContentRef: CampaignContentRef
    workspace: CampaignWorkspace
  }> = []

  for (const control of gitControls) {
    const workspace = await readPinnedGitWorkspace(runGit!, control.id, control.contentRef)
    const expectedTreeSha = sha1(JSON.stringify(encodeCampaignWorkspace(workspace)))
    gitBackups.push({
      campaignId: control.id,
      expectedRevision: control.revision,
      expectedTreeSha,
      sourceContentRef: control.contentRef,
      workspace,
    })
  }

  const backupDir = resolve(options.backupDirectory ?? '.studio/backups')
  await mkdir(backupDir, { recursive: true })
  const backupPath = resolve(backupDir, `git-to-cloudbase-${Date.now()}.json`)
  await writeFile(
    backupPath,
    `${JSON.stringify({
      createdAt: new Date().toISOString(),
      environment,
      mode: apply ? 'apply' : 'dry-run',
      ownerUid,
      totalArchives: archiveDocs.length,
      totalGitCampaigns: gitBackups.length,
      campaigns: gitBackups,
    }, null, 2)}\n`,
    { flag: 'wx', mode: 0o600 },
  )

  const migrated: Array<{ campaignId: string, newCommitSha: string, newRevision: number, oldCommitSha: string }> = []

  if (apply) {
    for (const item of gitBackups) {
      let existingHead
      try {
        existingHead = await workspaceStore.readHead(ownerUid, item.campaignId)
      }
      catch (error) {
        if (!error || typeof error !== 'object' || !('statusCode' in error) || error.statusCode !== 404)
          throw error
      }

      let revision
      if (existingHead) {
        if (existingHead.contentRef.treeSha !== item.expectedTreeSha) {
          throw new Error(
            `Existing CloudBase snapshot for ${item.campaignId} does not match pinned Git workspace (${existingHead.contentRef.treeSha} !== ${item.expectedTreeSha})`,
          )
        }
        revision = existingHead
      }
      else {
        revision = await workspaceStore.checkpoint({
          message: `chore(migration): backfill ${item.campaignId} from git ${item.sourceContentRef.commitSha.slice(0, 7)}`,
          ownerUid,
          workspace: item.workspace,
        })
      }

      const nextRevision = item.expectedRevision + 1
      const updateResult = await database
        .collection(CAMPAIGN_COLLECTION)
        .where({
          'contentRef.commitSha': item.sourceContentRef.commitSha,
          'id': item.campaignId,
          ownerUid,
          'revision': item.expectedRevision,
        })
        .update({
          contentRef: revision.contentRef,
          revision: nextRevision,
          updatedAt: new Date().toISOString(),
        })
      if (updateResult.code)
        throw new Error(`Failed to update campaign ${item.campaignId}: ${updateResult.message || updateResult.code}`)
      if (updateResult.updated !== 1)
        throw new Error(`Campaign ${item.campaignId} changed concurrently during backfill`)

      migrated.push({
        campaignId: item.campaignId,
        newCommitSha: revision.contentRef.commitSha,
        newRevision: nextRevision,
        oldCommitSha: item.sourceContentRef.commitSha,
      })
    }

    const postDocs = await listOwnerDocuments(database, CAMPAIGN_COLLECTION, ownerUid)
    const remainingGit = postDocs.filter((doc) => {
      const { _id, ownerUid: _ownerUid, ...rawControl } = doc
      return campaignControlRecordSchema.parse(rawControl).contentRef.provider === 'git'
    })
    if (remainingGit.length > 0)
      throw new Error(`Post-migration verification failed: ${remainingGit.length} campaign(s) still point to git`)
  }

  return {
    apply,
    backupPath,
    environment,
    invalidArchives: 0,
    migrated,
    totalArchives: archiveDocs.length,
    totalCampaigns: campaignDocs.length,
    totalGitCampaigns: gitBackups.length,
    verifyOnly: false,
  }
}

function createNitroFsStorage(baseDirectory: string): StudioWorkspaceStorage {
  function keyPath(key: string): string {
    const segments = key.split(':').filter(Boolean)
    return join(baseDirectory, ...segments)
  }

  return {
    async getItem<T>(key: string): Promise<T | null> {
      try {
        const raw = await readFile(keyPath(key), 'utf8')
        return JSON.parse(raw) as T
      }
      catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
          return null
        throw error
      }
    },
    async setItem<T>(key: string, value: T): Promise<void> {
      const target = keyPath(key)
      await mkdir(dirname(target), { recursive: true })
      const tempPath = `${target}.tmp-${process.pid}-${Date.now()}`
      await writeFile(tempPath, JSON.stringify(value), 'utf8')
      await rename(tempPath, target)
    },
  }
}

export async function runLocalWorkspaceBackfill(
  options: LocalBackfillOptions,
  gitRunnerFactory: (repoPath: string) => GitRunner = createDefaultGitRunner,
) {
  const apply = Boolean(options.apply)
  const verifyOnly = Boolean(options.verifyOnly)
  const controlDirectory = resolve(options.controlDirectory ?? '.studio/control')
  const storage = createNitroFsStorage(controlDirectory)
  const workspaceStore = createStorageCampaignWorkspaceStore(storage)

  let ownerEntries: string[] = []
  try {
    const dirEntries = await readdir(join(controlDirectory, 'campaign-controls'), { withFileTypes: true })
    ownerEntries = dirEntries.filter(entry => entry.isFile() && !entry.name.startsWith('.')).map(entry => entry.name)
  }
  catch (error) {
    if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT'))
      throw error
  }

  const controlsByOwner = new Map<string, CampaignControlRecord[]>()
  const gitControls: Array<{ control: CampaignControlRecord, ownerUid: string }> = []
  let totalCampaigns = 0

  for (const ownerUid of ownerEntries) {
    const rawList = await storage.getItem<unknown[]>(`campaign-controls:${ownerUid}`) ?? []
    const parsedList = rawList.map(item => campaignControlRecordSchema.parse(item))
    controlsByOwner.set(ownerUid, parsedList)
    totalCampaigns += parsedList.length
    for (const control of parsedList) {
      if (control.contentRef.provider === 'git')
        gitControls.push({ control, ownerUid })
    }
  }

  if (verifyOnly) {
    if (gitControls.length > 0)
      throw new Error(`Local cutover gate failed: ${gitControls.length} local campaign(s) still point to git (${gitControls.map(item => item.control.id).join(', ')})`)
    for (const [ownerUid, ownerControls] of controlsByOwner.entries()) {
      await verifyReadableWorkspaces(ownerControls, async (control) => {
        const revision = await workspaceStore.read(ownerUid, control.contentRef)
        const workspace = campaignWorkspaceSchema.parse(revision.workspace)
        campaignSchema.parse(composeCampaign(control, workspace))
      })
    }
    return {
      apply: false,
      controlDirectory,
      migrated: [],
      totalCampaigns,
      totalGitCampaigns: 0,
      verifyOnly: true,
    }
  }

  if (gitControls.length > 0 && !options.repositoryPath)
    throw new Error('Pass --repository-path <path-to-studio-content-checkout> to backfill remaining local git campaigns')

  const runGit = options.repositoryPath ? gitRunnerFactory(resolve(options.repositoryPath)) : undefined
  const gitBackups: Array<{
    campaignId: string
    expectedRevision: number
    ownerUid: string
    sourceContentRef: CampaignContentRef
    workspace: CampaignWorkspace
  }> = []

  for (const { control, ownerUid } of gitControls) {
    const workspace = await readPinnedGitWorkspace(runGit!, control.id, control.contentRef)
    gitBackups.push({
      campaignId: control.id,
      expectedRevision: control.revision,
      ownerUid,
      sourceContentRef: control.contentRef,
      workspace,
    })
  }

  const backupDir = resolve(options.backupDirectory ?? '.studio/backups')
  await mkdir(backupDir, { recursive: true })
  const backupPath = resolve(backupDir, `local-git-to-storage-${Date.now()}.json`)
  await writeFile(
    backupPath,
    `${JSON.stringify({
      controlDirectory,
      createdAt: new Date().toISOString(),
      mode: apply ? 'apply' : 'dry-run',
      totalGitCampaigns: gitBackups.length,
      campaigns: gitBackups,
    }, null, 2)}\n`,
    { flag: 'wx', mode: 0o600 },
  )

  const migrated: Array<{ campaignId: string, newCommitSha: string, newRevision: number, oldCommitSha: string, ownerUid: string }> = []
  if (apply) {
    const lockPath = join(controlDirectory, '.migrate-workspaces.lock')
    await mkdir(controlDirectory, { recursive: true })
    try {
      await writeFile(lockPath, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`, { flag: 'wx', mode: 0o600 })
    }
    catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST')
        throw new Error(`Local migration lock already exists at ${lockPath}; stop other migration runs before applying`)
      throw error
    }

    try {
      for (const item of gitBackups) {
        const revision = await workspaceStore.checkpoint({
          message: `chore(migration): backfill local ${item.campaignId} from git ${item.sourceContentRef.commitSha.slice(0, 7)}`,
          ownerUid: item.ownerUid,
          workspace: item.workspace,
        })
        await options.onAfterCheckpoint?.({ campaignId: item.campaignId, ownerUid: item.ownerUid })

        // Coordinate with live local Studio control writes before reading and swapping the owner's control pointer.
        const nextRevision = await withLocalControlLock(controlDirectory, async () => {
          const liveRawList = await storage.getItem<unknown[]>(`campaign-controls:${item.ownerUid}`) ?? []
          const liveControls = liveRawList.map(entry => campaignControlRecordSchema.parse(entry))
          const liveIdx = liveControls.findIndex(control => control.id === item.campaignId)
          if (liveIdx === -1)
            throw new Error(`Local control ${item.campaignId} disappeared during backfill`)
          const liveControl = liveControls[liveIdx]!
          if (
            liveControl.revision !== item.expectedRevision
            || liveControl.contentRef.provider !== 'git'
            || liveControl.contentRef.commitSha !== item.sourceContentRef.commitSha
          ) {
            throw new Error(`Local control ${item.campaignId} changed concurrently during backfill`)
          }

          const updatedRevision = liveControl.revision + 1
          liveControls[liveIdx] = campaignControlRecordSchema.parse({
            ...liveControl,
            contentRef: revision.contentRef,
            revision: updatedRevision,
            updatedAt: new Date().toISOString(),
          })
          await storage.setItem(`campaign-controls:${item.ownerUid}`, liveControls)
          return updatedRevision
        })

        migrated.push({
          campaignId: item.campaignId,
          newCommitSha: revision.contentRef.commitSha,
          newRevision: nextRevision,
          oldCommitSha: item.sourceContentRef.commitSha,
          ownerUid: item.ownerUid,
        })
      }
    }
    finally {
      await rm(lockPath, { force: true }).catch(() => {})
    }
  }

  return {
    apply,
    backupPath,
    controlDirectory,
    migrated,
    totalCampaigns,
    totalGitCampaigns: gitBackups.length,
    verifyOnly: false,
  }
}

function readArgument(args: string[], name: string): string {
  const index = args.indexOf(name)
  return index === -1 ? '' : String(args[index + 1] || '')
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  loadOperatorEnvironment()
  const apply = args.includes('--apply')
  const verifyOnly = args.includes('--verify')
  const local = args.includes('--local')
  const repositoryPath = readArgument(args, '--repository-path')
  const controlDirectory = readArgument(args, '--control-dir')

  if (local) {
    const summary = await runLocalWorkspaceBackfill({
      apply,
      ...(controlDirectory ? { controlDirectory } : {}),
      repositoryPath,
      verifyOnly,
    })
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  const environment = requiredEnvironment('NUXT_STUDIO_CLOUDBASE_ENV_ID')
  requiredEnvironment('CLOUDBASE_APIKEY')
  const ownerUid = requiredEnvironment('STUDIO_MIGRATION_OWNER_UID')

  studioWebRequire('ws')
  const cloudbaseModule = studioWebRequire('@cloudbase/js-sdk')
  const cloudbase = cloudbaseModule.default ?? cloudbaseModule
  const database = cloudbase.init({ env: environment }).database() as MigrationDatabase

  const summary = await runWorkspaceBackfill({
    apply,
    environment,
    ownerUid,
    repositoryPath,
    verifyOnly,
  }, database)
  console.log(JSON.stringify(summary, null, 2))
}

const isEntrypoint = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url
if (isEntrypoint) {
  main().then(() => {
    process.exit(0)
  }).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
