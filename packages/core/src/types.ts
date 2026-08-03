export type AssetKind = 'cover' | 'image' | 'video'

export type CampaignStage = 'draft' | 'prepared' | 'recorded' | 'published' | 'measuring'

export type PlatformId = 'bilibili' | 'douyin' | 'x'

export type PublicationStatus = 'planned' | 'ready' | 'published' | 'failed'

export type SkillAvailability = 'planned' | 'ready'

export interface AssetReference {
  assetId: string
  kind: AssetKind
  label: string
  provider: 'drive'
  sha256?: string
}

export interface Publication {
  platform: PlatformId
  publishedAt?: string
  status: PublicationStatus
  url?: string
}

export interface Campaign {
  assets: AssetReference[]
  id: string
  nextAction: string
  projectUrl: string
  publications: Publication[]
  stage: CampaignStage
  summary: string
  targetPlatforms: PlatformId[]
  title: string
  updatedAt: string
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
  skills: SkillRecipe[]
}
