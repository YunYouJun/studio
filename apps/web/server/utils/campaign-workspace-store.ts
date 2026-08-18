import type {
  CampaignContentRef,
  CampaignWorkspace,
  CampaignWorkspaceRevision,
} from '@yunyoujun/studio-core'

export interface CampaignWorkspaceCheckpoint {
  expectedContentRef?: CampaignContentRef
  message: string
  ownerUid: string
  workspace: CampaignWorkspace
}

export interface CampaignWorkspaceStore {
  checkpoint: (input: CampaignWorkspaceCheckpoint) => Promise<CampaignWorkspaceRevision>
  read: (ownerUid: string, contentRef: CampaignContentRef) => Promise<CampaignWorkspaceRevision>
  readHead: (ownerUid: string, campaignId: string) => Promise<CampaignWorkspaceRevision>
}

export interface GitSyncStatus {
  ahead: number
  behind: number
  branch: string
  canAutoPull: boolean
  clean: boolean
  connected: boolean
  diverged: boolean
  headCommitSha?: string
  remoteCommitSha?: string
  remoteAvailable: boolean
  repository: string
}

export interface GitSyncResult {
  action: 'fast_forwarded' | 'no_remote' | 'remote_unavailable' | 'up_to_date' | 'user_action_required'
  status: GitSyncStatus
}
