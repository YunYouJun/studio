import type { Campaign, PlatformId, Publication } from './types'
import { isPublicationPackCurrent } from './content'

export type RequiredPlatformPackField = 'assetIds' | 'coverText' | 'ctaText' | 'format' | 'tags'
export {
  getXiaohongshuAntiDiversionViolations,
  type XiaohongshuAntiDiversionField,
  type XiaohongshuAntiDiversionOptions,
  type XiaohongshuAntiDiversionReason,
  type XiaohongshuAntiDiversionViolation,
} from './xiaohongshu-anti-diversion'

export function isSocialDynamicPlatform(platform: PlatformId): boolean {
  return platform === 'qzone' || platform === 'wechat_moments'
}

export function getMissingPublicationPackFields(
  platform: PlatformId,
  pack: {
    assetIds: readonly string[]
    coverText?: string
    ctaText?: string
    format?: string
    tags: readonly string[]
  },
): RequiredPlatformPackField[] {
  if (isSocialDynamicPlatform(platform)) {
    return [
      pack.format !== 'dynamic' && 'format',
      pack.assetIds.length === 0 && 'assetIds',
    ].filter((field): field is RequiredPlatformPackField => Boolean(field))
  }

  if (platform === 'bilibili') {
    if (!pack.format)
      return []

    return [
      !['dynamic', 'video'].includes(pack.format) && 'format',
      pack.assetIds.length === 0 && 'assetIds',
    ].filter((field): field is RequiredPlatformPackField => Boolean(field))
  }

  if (platform !== 'xiaohongshu')
    return []

  return [
    !pack.format || !['note', 'video-note'].includes(pack.format) ? 'format' : false,
    !pack.coverText && 'coverText',
    !pack.ctaText && 'ctaText',
    pack.tags.length === 0 && 'tags',
    pack.assetIds.length === 0 && 'assetIds',
  ].filter((field): field is RequiredPlatformPackField => Boolean(field))
}

export interface PublicationApprovalCheck {
  approved: boolean
  reason?: 'approval_expired' | 'approval_mismatch' | 'approval_missing' | 'asset_changed' | 'campaign_changed' | 'pack_changed' | 'pack_missing' | 'publication_queue_blocked' | 'source_changed' | 'status_invalid'
}

export function findPublication(campaign: Campaign, platform: PlatformId): Publication | undefined {
  return campaign.publications.find(publication => publication.platform === platform)
}

export function getPublicationWaveIndex(campaign: Campaign, platform: PlatformId): number {
  return campaign.publicationQueue?.findIndex(wave => wave.platforms.includes(platform)) ?? -1
}

export function getPublicationQueueBlockers(campaign: Campaign, platform: PlatformId): PlatformId[] {
  const waveIndex = getPublicationWaveIndex(campaign, platform)
  if (waveIndex <= 0 || !campaign.publicationQueue)
    return []

  return campaign.publicationQueue
    .slice(0, waveIndex)
    .flatMap(wave => wave.platforms)
    .filter((candidate) => {
      return findPublication(campaign, candidate)?.status !== 'published'
    })
}

export function isPublicationQueueUnlocked(campaign: Campaign, platform: PlatformId): boolean {
  return getPublicationQueueBlockers(campaign, platform).length === 0
}

export function isPublicationApprovedForPublish(
  campaign: Campaign,
  platform: PlatformId,
  now = new Date(),
): PublicationApprovalCheck {
  const publication = findPublication(campaign, platform)
  if (!publication?.pack)
    return { approved: false, reason: 'pack_missing' }
  if (!isPublicationQueueUnlocked(campaign, platform))
    return { approved: false, reason: 'publication_queue_blocked' }
  if (!isPublicationPackCurrent(campaign, publication))
    return { approved: false, reason: 'source_changed' }
  if (!publication.approval)
    return { approved: false, reason: 'approval_missing' }
  if (publication.approval.platform !== platform)
    return { approved: false, reason: 'approval_mismatch' }
  if (publication.status !== 'approved' && publication.status !== 'publishing')
    return { approved: false, reason: 'status_invalid' }
  if (publication.approval.campaignRevision !== campaign.revision)
    return { approved: false, reason: 'campaign_changed' }
  if (publication.approval.packHash !== publication.pack.contentHash)
    return { approved: false, reason: 'pack_changed' }
  const approvedAssetIds = Object.keys(publication.approval.assetHashes).sort()
  const packAssetIds = [...new Set(publication.pack.assetIds)].sort()
  const assetsMatch = approvedAssetIds.length === packAssetIds.length
    && approvedAssetIds.every((assetId, index) => assetId === packAssetIds[index])
    && Object.entries(publication.approval.assetHashes).every(([assetId, sha256]) => {
      const asset = campaign.assets.find(candidate => candidate.assetId === assetId)
      return asset?.sha256?.toLowerCase() === sha256.toLowerCase()
    })
  if (!assetsMatch)
    return { approved: false, reason: 'asset_changed' }
  if (Date.parse(publication.approval.expiresAt) <= now.getTime())
    return { approved: false, reason: 'approval_expired' }

  return { approved: true }
}

export function invalidatePublicationApprovals(publications: Publication[]): Publication[] {
  return publications.map((publication) => {
    if ((!publication.approval && !publication.dispatch) || publication.status === 'published')
      return publication

    const { approval: _approval, dispatch: _dispatch, ...rest } = publication
    return {
      ...rest,
      status: publication.pack ? 'ready' : 'planned',
    }
  })
}
