import type {
  AssetKind,
  AssetReference,
  CampaignContentSource,
  PlatformId,
  Publication,
  PublicationPack,
} from './types'

export type CampaignArchiveStatus
  = | 'approved'
    | 'partially_published'
    | 'pending_approval'
    | 'published'
    | 'rejected'
    | 'superseded'

export type CampaignArchiveDeliverableStatus
  = | 'approved'
    | 'pending_approval'
    | 'published'
    | 'rejected'
    | 'skipped'
    | 'superseded'

export type ArchiveExecutionLeaseStatus = 'active' | 'consumed' | 'expired' | 'revoked'

export interface CampaignDraftPublication {
  pack?: PublicationPack
  platform: PlatformId
}

export interface CampaignShareHandoffDraft {
  assetIds: string[]
  body: string
  destinationUrl: string
  extra?: Record<string, unknown>
  id: string
  title: string
}

export interface CampaignDraftRecord {
  assets: AssetReference[]
  campaignId: string
  draftRevision: number
  handoffs: CampaignShareHandoffDraft[]
  publications: Publication[]
  source?: CampaignContentSource
  updatedAt: string
}

export interface CampaignArchiveHandoffInput {
  assetIds?: string[]
  body: string
  destinationUrl: string
  id: string
  title: string
}

export interface CampaignArchiveFileDescriptor {
  byteLength: number
  mediaType: string
  path: string
  sha256: string
}

export interface CampaignArchiveAssetDescriptor {
  assetId: string
  kind: AssetKind
  label: string
  sha256: string
}

export interface CampaignArchivePlatformDescriptor {
  assetIds: string[]
  contentHash: string
  path: string
  platform: PlatformId
  sourceRevision: number
}

export interface CampaignArchiveHandoffDescriptor {
  assetIds: string[]
  contentHash: string
  destinationUrl: string
  id: string
  path: string
}

export interface CampaignArchiveManifest {
  archiveId: string
  archiveVersion: string
  assets: CampaignArchiveAssetDescriptor[]
  campaignId: string
  createdAt: string
  files: CampaignArchiveFileDescriptor[]
  handoffs: CampaignArchiveHandoffDescriptor[]
  platforms: CampaignArchivePlatformDescriptor[]
  schemaVersion: 1
  source?: {
    contentHash: string
    sourceRevision: number
  }
}

export interface CampaignArchiveTextFile extends CampaignArchiveFileDescriptor {
  content: string
}

export interface CampaignArchiveBundlePlan {
  inputHash: string
  manifest: CampaignArchiveManifest
  manifestHash: string
  textFiles: CampaignArchiveTextFile[]
}

export interface CampaignArchiveApproval {
  approvedAt: string
  approvedBy: string
}

export interface CampaignArchiveRejection {
  reason: string
  rejectedAt: string
  rejectedBy: string
}

export interface CampaignArchiveDeliverableRecord {
  assetHashes: Record<string, string>
  contentHash: string
  id: string
  kind: 'handoff' | 'platform'
  platform?: PlatformId
  publishedAt?: string
  skipReason?: string
  status: CampaignArchiveDeliverableStatus
  url?: string
}

export interface CampaignArchiveRecord {
  approval?: CampaignArchiveApproval
  archiveId: string
  archiveVersion: string
  bundleAssetId: string
  bundleSha256: string
  campaignId: string
  createdAt: string
  deliverables: CampaignArchiveDeliverableRecord[]
  inputHash: string
  manifestHash: string
  provider: 'drive'
  rejection?: CampaignArchiveRejection
  schemaVersion: 1
  sourceRevision?: number
  status: CampaignArchiveStatus
  supersedesArchiveId?: string
  supersededAt?: string
}

export interface CampaignArchiveTombstone {
  archiveId: string
  archiveVersion: string
  campaignId: string
  deletedAt: string
  manifestHash: string
  terminalStatus: 'rejected' | 'superseded'
}

export interface ArchiveExecutionLease {
  archiveId: string
  campaignId: string
  consumedAt?: string
  createdAt: string
  createdBy: string
  deliverableId: string
  expiresAt: string
  leaseId: string
  status: ArchiveExecutionLeaseStatus
}
