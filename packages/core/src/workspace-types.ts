import type {
  AssetReference,
  Campaign,
  CampaignContentSource,
  PlatformId,
  Publication,
  PublicationPack,
} from './types'

export const CAMPAIGN_WORKSPACE_SCHEMA_VERSION = 1 as const

export type CampaignContentProvider = 'cloudbase' | 'git' | 'memory'

export type CampaignContentDriver = 'cloudbase' | 'memory'

export interface CampaignContentRef {
  branch: string
  commitSha: string
  path: string
  provider: CampaignContentProvider
  repository: string
  treeSha: string
}

export type CampaignPublicationControl = Omit<Publication, 'pack'>

export type CampaignControlRecord = Omit<Campaign, 'assets' | 'content' | 'publications'> & {
  contentRef: CampaignContentRef
  publications: CampaignPublicationControl[]
}

export interface CampaignShareHandoffDraft {
  assetIds: string[]
  body: string
  destinationUrl: string
  extra?: Record<string, unknown>
  id: string
  title: string
}

export interface CampaignWorkspacePublication {
  pack: PublicationPack
  platform: PlatformId
}

export interface CampaignWorkspace {
  assets: AssetReference[]
  campaignId: string
  handoffs: CampaignShareHandoffDraft[]
  publications: CampaignWorkspacePublication[]
  schemaVersion: typeof CAMPAIGN_WORKSPACE_SCHEMA_VERSION
  source?: CampaignContentSource
  updatedAt: string
}

export interface CampaignWorkspaceRevision {
  contentRef: CampaignContentRef
  workspace: CampaignWorkspace
}

export type CampaignWorkspaceFiles = Record<string, string>
