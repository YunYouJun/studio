import type {
  PLATFORM_IDS,
  PUBLICATION_FORMATS,
  RECEIPT_ARTIFACT_KINDS,
  RECEIPT_STATUSES,
} from './constants'

export type AssetKind = 'cover' | 'image' | 'video'

export type CampaignStage = 'draft' | 'prepared' | 'recorded' | 'published' | 'measuring'

export type PlatformId = (typeof PLATFORM_IDS)[number]

export type PublicationFormat = (typeof PUBLICATION_FORMATS)[number]

export type PublicationStatus = 'planned' | 'ready' | 'approved' | 'publishing' | 'published' | 'failed'

export type ReceiptKind
  = | 'asset_attached'
    | 'campaign_created'
    | 'campaign_updated'
    | 'notification'
    | 'platform_feedback'
    | 'publication_approved'
    | 'publication_pack_prepared'
    | 'publication_recorded'
    | 'skill_run'

export type ReceiptArtifactKind = (typeof RECEIPT_ARTIFACT_KINDS)[number]

export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number]

export type SkillAvailability = 'planned' | 'ready'

export interface AssetReference {
  assetId: string
  kind: AssetKind
  label: string
  provider: 'drive'
  sha256?: string
}

export interface PublicationPack {
  artifactRef?: string
  assetIds: string[]
  body: string
  contentHash: string
  coverProjectRef?: string
  coverText?: string
  ctaText?: string
  ctaUrl?: string
  format?: PublicationFormat
  preparedAt: string
  sourceRevision: number
  summary: string
  tags: string[]
  title: string
}

export interface PublicationApproval {
  approvalId: string
  assetHashes: Record<string, string>
  approvedAt: string
  approvedBy: string
  campaignRevision: number
  expiresAt: string
  packHash: string
  platform: PlatformId
}

export interface Publication {
  approval?: PublicationApproval
  contentId?: string
  pack?: PublicationPack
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

export interface ReceiptArtifact {
  kind: ReceiptArtifactKind
  platform?: PlatformId
  ref: string
}

export interface StudioReceipt {
  artifacts: ReceiptArtifact[]
  campaignId: string
  coverGeneration?: CampaignCoverReceipt
  createdAt: string
  id: string
  invocationId?: string
  kind: ReceiptKind
  outputs: ReceiptOutput[]
  requiresApproval: boolean
  retryable: boolean
  retryGuidance?: string
  skillId?: string
  status: ReceiptStatus
  summary: string
  warnings: string[]
}

export interface CampaignCoverOutput {
  asset: AssetReference
  auditRef: string
  height: number
  platform: PlatformId
  templateId: string
  width: number
}

export interface CampaignCoverReceipt {
  schemaVersion: 1
  kind: 'campaign-cover-generation'
  campaignId: string
  generator: {
    id: 'everything-generator/cover-generator'
    version: string
  }
  manifestRef: string
  outputs: CampaignCoverOutput[]
  projectRef: string
  sourceRevision: number
  warnings: Array<{
    message: string
    platform?: PlatformId
  }>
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
