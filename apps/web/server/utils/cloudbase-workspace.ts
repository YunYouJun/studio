import type { CampaignContentRef, CampaignWorkspace, CampaignWorkspaceRevision } from '@yunyoujun/studio-core'
import type { CampaignWorkspaceCheckpoint, CampaignWorkspaceStore } from './campaign-workspace-store'
import type { CloudbaseWorkspaceDatabase, CloudbaseWorkspaceWriteResult } from './cloudbase-workspace-types'
import { createHash } from 'node:crypto'
import { encodeCampaignWorkspace, getCampaignWorkspacePath } from '@yunyoujun/studio-core'
import { createError } from 'h3'
import { WORKSPACE_COLLECTION } from './cloudbase-workspace-types'
import { campaignWorkspaceSchema } from './studio-schemas'

const MAX_SEQUENCE_RETRIES = 3

interface StoredWorkspaceSnapshot {
  campaignId: string
  commitSha: string
  contentRef: CampaignContentRef
  createdAt: string
  message: string
  ownerUid: string
  sequence: number
  treeSha: string
  workspace: CampaignWorkspace
}

function sha1(value: string): string {
  return createHash('sha1').update(value).digest('hex')
}

function isDuplicateWriteError(error: unknown): boolean {
  if (!error || typeof error !== 'object')
    return false
  const record = error as { code?: unknown, message?: unknown }
  const code = String(record.code ?? '').toLowerCase()
  const message = String(record.message ?? '').toLowerCase()
  return (
    code.includes('duplicate')
    || code.includes('11000')
    || code.includes('conflict')
    || message.includes('duplicate')
    || message.includes('e11000')
  )
}

export class CloudBaseCampaignWorkspaceStore implements CampaignWorkspaceStore {
  private readonly databasePromise: Promise<CloudbaseWorkspaceDatabase>

  constructor(database: CloudbaseWorkspaceDatabase | Promise<CloudbaseWorkspaceDatabase>) {
    this.databasePromise = Promise.resolve(database)
  }

  private async getLatestSnapshot(ownerUid: string, campaignId: string): Promise<StoredWorkspaceSnapshot | undefined> {
    const database = await this.databasePromise
    const result = await database
      .collection(WORKSPACE_COLLECTION)
      .where({ campaignId, ownerUid })
      .orderBy('sequence', 'desc')
      .limit(1)
      .get()
    if (result.code)
      throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign workspace could not be read' })
    return result.data[0] as StoredWorkspaceSnapshot | undefined
  }

  private async verifyBaseRevision(ownerUid: string, campaignId: string, expected: CampaignContentRef): Promise<void> {
    if (expected.path !== getCampaignWorkspacePath(campaignId))
      throw createError({ statusCode: 409, statusMessage: 'Campaign workspace base revision does not match campaign' })
    try {
      await this.read(ownerUid, expected)
    }
    catch (error) {
      if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404)
        throw createError({ statusCode: 409, statusMessage: 'Campaign workspace changed in another session' })
      throw error
    }
  }

  async checkpoint(input: CampaignWorkspaceCheckpoint): Promise<CampaignWorkspaceRevision> {
    const workspace = campaignWorkspaceSchema.parse(input.workspace)
    const files = encodeCampaignWorkspace(workspace)
    const treeSha = sha1(JSON.stringify(files))

    if (input.expectedContentRef)
      await this.verifyBaseRevision(input.ownerUid, workspace.campaignId, input.expectedContentRef)

    const database = await this.databasePromise
    for (let attempt = 0; attempt < MAX_SEQUENCE_RETRIES; attempt += 1) {
      const current = await this.getLatestSnapshot(input.ownerUid, workspace.campaignId)
      if (!input.expectedContentRef && current) {
        if (current.contentRef.treeSha === treeSha) {
          return {
            contentRef: structuredClone(current.contentRef),
            workspace: campaignWorkspaceSchema.parse(current.workspace),
          }
        }
        throw createError({ statusCode: 409, statusMessage: 'Campaign workspace already exists with different content' })
      }

      const sequence = (current?.sequence ?? 0) + 1
      const commitSha = sha1(`${input.expectedContentRef?.commitSha ?? ''}\0${input.message}\0${treeSha}\0${sequence}`)
      const contentRef: CampaignContentRef = {
        branch: 'main',
        commitSha,
        path: getCampaignWorkspacePath(workspace.campaignId),
        provider: 'cloudbase',
        repository: 'cloudbase',
        treeSha,
      }

      const snapshot: StoredWorkspaceSnapshot = {
        campaignId: workspace.campaignId,
        commitSha,
        contentRef,
        createdAt: new Date().toISOString(),
        message: input.message,
        ownerUid: input.ownerUid,
        sequence,
        treeSha,
        workspace: structuredClone(workspace),
      }

      let writeResult: CloudbaseWorkspaceWriteResult
      try {
        writeResult = await database.collection(WORKSPACE_COLLECTION).add(snapshot as unknown as Record<string, unknown>)
      }
      catch (error) {
        if (isDuplicateWriteError(error))
          continue
        throw createError({
          cause: error,
          statusCode: 502,
          statusMessage: error instanceof Error ? error.message : 'Campaign workspace snapshot could not be saved',
        })
      }
      if (!writeResult.code) {
        return {
          contentRef: structuredClone(contentRef),
          workspace: structuredClone(workspace),
        }
      }
      if (!isDuplicateWriteError(writeResult))
        throw createError({ statusCode: 502, statusMessage: writeResult.message || 'Campaign workspace snapshot could not be saved' })
    }

    throw createError({ statusCode: 409, statusMessage: 'Campaign workspace changed concurrently' })
  }

  async read(ownerUid: string, contentRef: CampaignContentRef): Promise<CampaignWorkspaceRevision> {
    const database = await this.databasePromise
    const result = await database
      .collection(WORKSPACE_COLLECTION)
      .where({ commitSha: contentRef.commitSha, ownerUid })
      .limit(1)
      .get()
    if (result.code)
      throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign workspace snapshot could not be read' })

    const document = result.data[0] as StoredWorkspaceSnapshot | undefined
    if (
      !document
      || document.contentRef.treeSha !== contentRef.treeSha
      || document.contentRef.path !== contentRef.path
      || getCampaignWorkspacePath(document.campaignId) !== contentRef.path
    ) {
      throw createError({ statusCode: 404, statusMessage: 'Campaign workspace revision was not found' })
    }

    return {
      contentRef: structuredClone(document.contentRef),
      workspace: campaignWorkspaceSchema.parse(document.workspace),
    }
  }

  async readHead(ownerUid: string, campaignId: string): Promise<CampaignWorkspaceRevision> {
    const current = await this.getLatestSnapshot(ownerUid, campaignId)
    if (!current)
      throw createError({ statusCode: 404, statusMessage: 'Campaign workspace head was not found' })

    return {
      contentRef: structuredClone(current.contentRef),
      workspace: campaignWorkspaceSchema.parse(current.workspace),
    }
  }
}
