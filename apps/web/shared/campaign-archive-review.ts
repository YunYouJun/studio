import type { CampaignArchiveAssetDescriptor, CampaignArchiveRecord, PlatformId } from '@yunyoujun/studio-core'

export interface ArchiveReviewAsset extends CampaignArchiveAssetDescriptor {
  url: string
}

export interface ArchiveReviewItem {
  id: string
  platform?: PlatformId
  title: string
  body: string
  contentHash: string
  summary?: string
  destinationUrl?: string
  assets: ArchiveReviewAsset[]
}

export interface CampaignArchiveReview {
  items: ArchiveReviewItem[]
}

export const ARCHIVE_STATUS_LABELS: Record<CampaignArchiveRecord['status'], string> = {
  approved: '已批准',
  partially_published: '部分已发布',
  pending_approval: '待你审批',
  published: '已发布',
  rejected: '需要修改',
  superseded: '已被新版替代',
}

export function archiveAssetUrl(assetId: string, sha256: string): string {
  return `/api/drive/items/${encodeURIComponent(assetId)}/download?sha256=${sha256}`
}
