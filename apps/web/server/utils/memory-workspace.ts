import type { CampaignWorkspaceRevision } from '@yunyoujun/studio-core'
import type {
  CampaignWorkspaceCheckpoint,
  CampaignWorkspaceStore,
  StudioWorkspaceStorage,
} from './campaign-workspace-store'
import { createHash, randomUUID } from 'node:crypto'
import { encodeCampaignWorkspace, getCampaignWorkspacePath } from '@yunyoujun/studio-core'
import { createError } from 'h3'

/** Creates an in-process per-owner FIFO async queue so read-modify-write sequences do not interleave. */
export function createOwnerSerializer(): <T>(ownerUid: string, task: () => Promise<T>) => Promise<T> {
  const queues = new Map<string, Promise<void>>()
  return function runSerializedForOwner<T>(ownerUid: string, task: () => Promise<T>): Promise<T> {
    const previous = queues.get(ownerUid) ?? Promise.resolve()
    const run = previous.then(task, task)
    const tail = run.then(() => undefined, () => undefined)
    queues.set(ownerUid, tail)
    void tail.then(() => {
      if (queues.get(ownerUid) === tail)
        queues.delete(ownerUid)
    })
    return run
  }
}

// Serialize Nitro storage writes across per-request store instances per owner.
const runSerializedForOwner = createOwnerSerializer()

function digest(value: string): string {
  return createHash('sha1').update(value).digest('hex')
}

function revisionKey(ownerUid: string, commitSha: string): string {
  return `${ownerUid}:${commitSha}`
}

function workspaceKey(ownerUid: string, campaignId: string): string {
  return `${ownerUid}:${campaignId}`
}

function buildNextRevision(
  input: CampaignWorkspaceCheckpoint,
  current: CampaignWorkspaceRevision | undefined,
  sequenceHint: number | string,
  hasExpectedRevision: boolean,
): CampaignWorkspaceRevision {
  if (input.expectedContentRef && !hasExpectedRevision)
    throw createError({ statusCode: 409, statusMessage: 'Campaign workspace changed in another memory session' })

  const files = encodeCampaignWorkspace(input.workspace)
  if (!input.expectedContentRef && current) {
    if (JSON.stringify(encodeCampaignWorkspace(current.workspace)) !== JSON.stringify(files))
      throw createError({ statusCode: 409, statusMessage: 'Campaign memory workspace already exists with different content' })
    return structuredClone(current)
  }

  const treeSha = digest(JSON.stringify(files))
  const commitSha = digest(`${input.expectedContentRef?.commitSha ?? ''}\0${input.message}\0${treeSha}\0${sequenceHint}`)
  return {
    contentRef: {
      branch: 'main',
      commitSha,
      path: getCampaignWorkspacePath(input.workspace.campaignId),
      provider: 'memory',
      repository: 'memory',
      treeSha,
    },
    workspace: structuredClone(input.workspace),
  }
}

export class MemoryCampaignWorkspaceStore implements CampaignWorkspaceStore {
  private readonly current = new Map<string, CampaignWorkspaceRevision>()
  private readonly revisions = new Map<string, CampaignWorkspaceRevision>()
  private sequence = 0

  private hasMatchingRevision(ownerUid: string, contentRef: CampaignWorkspaceRevision['contentRef']): boolean {
    const existing = this.revisions.get(revisionKey(ownerUid, contentRef.commitSha))
    return Boolean(
      existing
      && existing.contentRef.treeSha === contentRef.treeSha
      && existing.contentRef.path === contentRef.path,
    )
  }

  async checkpoint(input: CampaignWorkspaceCheckpoint): Promise<CampaignWorkspaceRevision> {
    const key = workspaceKey(input.ownerUid, input.workspace.campaignId)
    const current = this.current.get(key)
    const hasExpected = input.expectedContentRef
      ? this.hasMatchingRevision(input.ownerUid, input.expectedContentRef)
      : false
    const revision = buildNextRevision(input, current, this.sequence + 1, hasExpected)
    if (current && revision.contentRef.commitSha === current.contentRef.commitSha) {
      if (!this.revisions.has(revisionKey(input.ownerUid, current.contentRef.commitSha)))
        this.revisions.set(revisionKey(input.ownerUid, current.contentRef.commitSha), structuredClone(current))
      return revision
    }
    this.sequence += 1
    this.revisions.set(revisionKey(input.ownerUid, revision.contentRef.commitSha), revision)
    this.current.set(key, revision)
    return structuredClone(revision)
  }

  async read(ownerUid: string, contentRef: CampaignWorkspaceRevision['contentRef']): Promise<CampaignWorkspaceRevision> {
    const revision = this.revisions.get(revisionKey(ownerUid, contentRef.commitSha))
    if (!revision || revision.contentRef.treeSha !== contentRef.treeSha || revision.contentRef.path !== contentRef.path)
      throw createError({ statusCode: 404, statusMessage: 'Campaign memory workspace revision was not found' })
    return structuredClone(revision)
  }

  async readHead(ownerUid: string, campaignId: string): Promise<CampaignWorkspaceRevision> {
    const revision = this.current.get(workspaceKey(ownerUid, campaignId))
    if (!revision)
      throw createError({ statusCode: 404, statusMessage: 'Campaign memory workspace head was not found' })
    return structuredClone(revision)
  }
}

export function createStorageCampaignWorkspaceStore(
  storage: StudioWorkspaceStorage,
): CampaignWorkspaceStore {
  const headItemKey = (ownerUid: string, campaignId: string) => `campaign-workspace-head:${ownerUid}:${campaignId}`
  const revisionItemKey = (ownerUid: string, commitSha: string) => `campaign-workspace-revision:${ownerUid}:${commitSha}`
  const legacyHeadsKey = (ownerUid: string) => `campaign-workspace-heads:${ownerUid}`
  const legacyRevisionsKey = (ownerUid: string) => `campaign-workspace-revisions:${ownerUid}`
  let storageSequence = 0

  async function readRevisionByCommit(ownerUid: string, commitSha: string): Promise<CampaignWorkspaceRevision | undefined> {
    const individual = await storage.getItem<CampaignWorkspaceRevision>(revisionItemKey(ownerUid, commitSha))
    if (individual)
      return individual
    const legacy = await storage.getItem<Record<string, CampaignWorkspaceRevision>>(legacyRevisionsKey(ownerUid))
    return legacy?.[commitSha]
  }

  async function readHeadByCampaign(ownerUid: string, campaignId: string): Promise<CampaignWorkspaceRevision | undefined> {
    const individual = await storage.getItem<CampaignWorkspaceRevision>(headItemKey(ownerUid, campaignId))
    if (individual)
      return individual
    const legacy = await storage.getItem<Record<string, CampaignWorkspaceRevision>>(legacyHeadsKey(ownerUid))
    return legacy?.[campaignId]
  }

  return {
    checkpoint(input) {
      return runSerializedForOwner(input.ownerUid, async () => {
        const [current, expected] = await Promise.all([
          readHeadByCampaign(input.ownerUid, input.workspace.campaignId),
          input.expectedContentRef
            ? readRevisionByCommit(input.ownerUid, input.expectedContentRef.commitSha)
            : Promise.resolve(undefined),
        ])
        const hasExpected = Boolean(
          input.expectedContentRef
          && expected
          && expected.contentRef.treeSha === input.expectedContentRef.treeSha
          && expected.contentRef.path === input.expectedContentRef.path,
        )
        const sequenceToken = `${++storageSequence}-${randomUUID()}`
        const revision = buildNextRevision(input, current, sequenceToken, hasExpected)

        if (current && revision.contentRef.commitSha === current.contentRef.commitSha) {
          const existingIndividual = await storage.getItem<CampaignWorkspaceRevision>(revisionItemKey(input.ownerUid, current.contentRef.commitSha))
          if (!existingIndividual)
            await storage.setItem(revisionItemKey(input.ownerUid, current.contentRef.commitSha), structuredClone(current))
          return revision
        }

        // Persist immutable per-commit revision before advancing the per-campaign head pointer
        // so failed or partial writes never overwrite previously pinned snapshots.
        await storage.setItem(revisionItemKey(input.ownerUid, revision.contentRef.commitSha), revision)
        await storage.setItem(headItemKey(input.ownerUid, input.workspace.campaignId), revision)
        return structuredClone(revision)
      })
    },
    async read(ownerUid, contentRef) {
      const revision = await readRevisionByCommit(ownerUid, contentRef.commitSha)
      if (!revision || revision.contentRef.treeSha !== contentRef.treeSha || revision.contentRef.path !== contentRef.path)
        throw createError({ statusCode: 404, statusMessage: 'Campaign workspace revision was not found' })
      return structuredClone(revision)
    },
    async readHead(ownerUid, campaignId) {
      const revision = await readHeadByCampaign(ownerUid, campaignId)
      if (!revision)
        throw createError({ statusCode: 404, statusMessage: 'Campaign workspace head was not found' })
      return structuredClone(revision)
    },
  }
}

export const memoryCampaignWorkspaceStore = new MemoryCampaignWorkspaceStore()
