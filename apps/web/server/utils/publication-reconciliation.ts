import type { Campaign, CampaignArchiveRecord, Publication } from '@yunyoujun/studio-core'
import { getCampaignSourceRevision, resolveBilibiliVideoUrl } from '@yunyoujun/studio-core'
import { createError } from 'h3'

/** Records a fact checked on Bilibili, independently of Studio's execution approval. */
export function reconcileBilibiliPublication(campaign: Campaign, input: {
  expectedRevision: number
  publishedAt: string
  recordedBy: string
  url: string
}, now = new Date()): Publication[] {
  if (campaign.revision !== input.expectedRevision)
    throw createError({ statusCode: 409, statusMessage: 'Campaign changed; refresh before recording the publication' })
  const resolved = resolveBilibiliVideoUrl(input.url)
  const current = campaign.publications.find(item => item.platform === 'bilibili')
  if (!resolved || current?.pack?.format !== 'video')
    throw createError({ statusCode: 400, statusMessage: 'A prepared video pack and canonical BV video URL are required' })
  if (current.url && current.url !== resolved.url)
    throw createError({ statusCode: 409, statusMessage: 'Another published video is already recorded; do not overwrite it' })
  if (current.status === 'published' && current.reconciliation)
    return campaign.publications
  if (current.pack.sourceRevision !== getCampaignSourceRevision(campaign))
    throw createError({ statusCode: 409, statusMessage: 'Align the final publication pack with the current source before reconciliation' })
  if (!Number.isFinite(Date.parse(input.publishedAt)) || Date.parse(input.publishedAt) > now.getTime())
    throw createError({ statusCode: 400, statusMessage: 'Publication time must be a valid past time' })
  const assetHashes = Object.fromEntries(current.pack.assetIds.map((assetId) => {
    const asset = campaign.assets.find(item => item.assetId === assetId)
    if (!asset?.sha256)
      throw createError({ statusCode: 409, statusMessage: 'Every published asset must have a verified immutable hash' })
    return [assetId, asset.sha256.toLowerCase()]
  }))
  const { approval: _approval, dispatch: _dispatch, ...rest } = current
  return campaign.publications.map(item => item.platform !== 'bilibili'
    ? item
    : {
        ...rest,
        ...resolved,
        publishedAt: input.publishedAt,
        status: 'published',
        reconciliation: { assetHashes, packHash: current.pack!.contentHash, recordedAt: now.toISOString(), recordedBy: input.recordedBy, sourceRevision: current.pack!.sourceRevision },
      })
}

/** Backfills matching published facts into an archive without minting execution approval. */
export function reconcilePublishedArchive(archive: CampaignArchiveRecord, campaign: Campaign): CampaignArchiveRecord {
  const deliverables = archive.deliverables.map((item) => {
    const publication = campaign.publications.find(value => value.platform === item.platform)
    const fact = publication?.reconciliation
    if (item.kind !== 'platform' || publication?.status !== 'published' || !fact || !publication.url || !publication.publishedAt)
      return item
    const sameAssets = Object.keys(item.assetHashes).length === Object.keys(fact.assetHashes).length
      && Object.entries(item.assetHashes).every(([id, hash]) => fact.assetHashes[id] === hash)
    if (fact.packHash !== item.contentHash || !sameAssets || fact.sourceRevision !== archive.sourceRevision)
      throw createError({ statusCode: 409, statusMessage: 'Archive differs from the recorded publication; reconcile the exact published version' })
    return { ...item, publishedAt: publication.publishedAt, status: 'published' as const, url: publication.url }
  })
  return { ...archive, deliverables, status: deliverables.every(item => item.status === 'published') ? 'published' : archive.status }
}

/** Repairs the final link after a successful archive write and an interrupted Campaign write. */
export function bindPublishedArchive(archive: CampaignArchiveRecord, campaign: Campaign): Publication[] {
  const verified = reconcilePublishedArchive(archive, campaign)
  let changed = false
  const publications = campaign.publications.map((publication) => {
    const item = verified.deliverables.find(item => item.platform === publication.platform && item.status === 'published')
    if (!item || !publication.reconciliation || publication.reconciliation.archiveId === archive.archiveId)
      return publication
    changed = true
    return { ...publication, reconciliation: { ...publication.reconciliation, archiveId: archive.archiveId } }
  })
  return changed ? publications : campaign.publications
}
