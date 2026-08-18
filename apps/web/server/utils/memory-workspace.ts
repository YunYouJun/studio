import type { CampaignWorkspaceRevision } from '@yunyoujun/studio-core'
import type { CampaignWorkspaceCheckpoint, CampaignWorkspaceStore } from './campaign-workspace-store'
import { createHash } from 'node:crypto'
import { encodeCampaignWorkspace, getCampaignWorkspacePath } from '@yunyoujun/studio-core'
import { createError } from 'h3'

function digest(value: string): string {
  return createHash('sha1').update(value).digest('hex')
}

function revisionKey(ownerUid: string, commitSha: string): string {
  return `${ownerUid}:${commitSha}`
}

function workspaceKey(ownerUid: string, campaignId: string): string {
  return `${ownerUid}:${campaignId}`
}

export class MemoryCampaignWorkspaceStore implements CampaignWorkspaceStore {
  private readonly current = new Map<string, CampaignWorkspaceRevision>()
  private readonly revisions = new Map<string, CampaignWorkspaceRevision>()

  async checkpoint(input: CampaignWorkspaceCheckpoint): Promise<CampaignWorkspaceRevision> {
    const key = workspaceKey(input.ownerUid, input.workspace.campaignId)
    const current = this.current.get(key)
    if (input.expectedContentRef && current?.contentRef.treeSha !== input.expectedContentRef.treeSha)
      throw createError({ statusCode: 409, statusMessage: 'Campaign workspace changed in another memory session' })
    const files = encodeCampaignWorkspace(input.workspace)
    if (!input.expectedContentRef && current) {
      if (JSON.stringify(encodeCampaignWorkspace(current.workspace)) !== JSON.stringify(files))
        throw createError({ statusCode: 409, statusMessage: 'Campaign memory workspace already exists with different content' })
      return structuredClone(current)
    }
    const treeSha = digest(JSON.stringify(files))
    const commitSha = digest(`${current?.contentRef.commitSha ?? ''}\0${input.message}\0${treeSha}`)
    const revision: CampaignWorkspaceRevision = {
      contentRef: {
        branch: 'main',
        commitSha,
        path: getCampaignWorkspacePath(input.workspace.campaignId),
        provider: 'git',
        repository: 'memory',
        treeSha,
      },
      workspace: structuredClone(input.workspace),
    }
    this.current.set(key, revision)
    this.revisions.set(revisionKey(input.ownerUid, commitSha), revision)
    return structuredClone(revision)
  }

  async read(ownerUid: string, contentRef: CampaignWorkspaceRevision['contentRef']): Promise<CampaignWorkspaceRevision> {
    const revision = this.revisions.get(revisionKey(ownerUid, contentRef.commitSha))
    if (!revision || revision.contentRef.treeSha !== contentRef.treeSha)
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

export const memoryCampaignWorkspaceStore = new MemoryCampaignWorkspaceStore()
