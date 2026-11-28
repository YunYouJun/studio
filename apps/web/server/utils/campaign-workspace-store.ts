import type {
  CampaignContentRef,
  CampaignWorkspace,
  CampaignWorkspaceRevision,
} from '@yunyoujun/studio-core'

export interface StudioWorkspaceStorage {
  getItem: <T>(key: string) => Promise<T | null>
  setItem: <T>(key: string, value: T) => Promise<void>
}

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
