export type AssetKind = 'cover' | 'image' | 'video'

export type CampaignStage = 'draft' | 'prepared' | 'recorded' | 'published' | 'measuring'

export type PlatformId = 'bilibili' | 'douyin' | 'x'

export type PublicationStatus = 'planned' | 'ready' | 'published' | 'failed'

export type ReceiptKind = 'campaign_created' | 'campaign_updated' | 'platform_feedback' | 'publication_recorded' | 'skill_run'

export type ReceiptStatus = 'failed' | 'requires_action' | 'succeeded'

export type SkillAvailability = 'planned' | 'ready'

export interface AssetReference {
  assetId: string
  kind: AssetKind
  label: string
  provider: 'drive'
  sha256?: string
}

export interface Publication {
  contentId?: string
  platform: PlatformId
  publishedAt?: string
  status: PublicationStatus
  url?: string
}

export interface Campaign {
  assets: AssetReference[]
  createdAt: string
  id: string
  nextAction: string
  projectUrl: string
  publications: Publication[]
  revision: number
  stage: CampaignStage
  summary: string
  targetPlatforms: PlatformId[]
  title: string
  updatedAt: string
}

export interface ReceiptOutput {
  label: string
  url?: string
  value: string
}

export interface StudioReceipt {
  campaignId: string
  createdAt: string
  id: string
  kind: ReceiptKind
  outputs: ReceiptOutput[]
  requiresApproval: boolean
  skillId?: string
  status: ReceiptStatus
  summary: string
}

export type StudioStorageDriver = 'cloudbase' | 'memory'

export interface StudioSyncState {
  collection: string
  driver: StudioStorageDriver
  environment: string
  lastSyncedAt: string
  ready: boolean
}

export interface SkillRecipe {
  availability: SkillAvailability
  description: string
  id: string
  inputs: string[]
  outputs: string[]
  title: string
  trigger: string
}

export interface WorkbenchMetrics {
  activeCampaigns: number
  recordedLinks: number
  readyToPublish: number
}

export interface WorkbenchSnapshot {
  campaigns: Campaign[]
  metrics: WorkbenchMetrics
  receipts: StudioReceipt[]
  skills: SkillRecipe[]
  sync: StudioSyncState
}
