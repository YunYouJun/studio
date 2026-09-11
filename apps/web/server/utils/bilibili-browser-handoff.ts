import type { Campaign, Publication } from '@yunyoujun/studio-core'
import type { PublicationBrowserHandoffApiResult } from '../../shared/publication-adapters'
import { createError } from 'h3'

export function assertBilibiliVideoPack(campaign: Campaign, publication?: Publication): void {
  const pack = publication?.pack
  const assets = pack?.assetIds.map(id => campaign.assets.find(asset => asset.assetId === id)) ?? []
  if (publication?.platform !== 'bilibili' || pack?.format !== 'video'
    || !pack.title.trim() || pack.title.length > 80 || !pack.body.trim() || pack.body.length > 2000
    || !pack.tags.length || pack.tags.length > 10
    || assets.some(asset => !asset?.sha256 || !/^[a-f\d]{64}$/iu.test(asset.sha256))
    || assets.filter(asset => asset?.kind === 'video').length !== 1
    || assets.filter(asset => asset?.kind === 'cover').length !== 1) {
    throw createError({ statusCode: 409, statusMessage: 'Bilibili handoff requires a video pack with title, description, tags, one pinned video and one pinned cover' })
  }
}

export function createBilibiliBrowserHandoff(input: {
  campaign: Campaign
  publication: Publication
  attemptId: string
  receiptId: string
}): PublicationBrowserHandoffApiResult {
  const { campaign, publication } = input
  assertBilibiliVideoPack(campaign, publication)
  const pack = publication.pack!
  const dispatch = publication.dispatch
  if (publication.status !== 'publishing' || dispatch?.adapter !== 'bilibili-browser'
    || dispatch.attemptId !== input.attemptId || !['in_progress', 'unknown'].includes(dispatch.state)
    || dispatch.packHash !== pack.contentHash || dispatch.sourceRevision !== pack.sourceRevision
    || pack.assetIds.some(id => dispatch.assetHashes[id]?.toLowerCase() !== campaign.assets.find(asset => asset.assetId === id)?.sha256?.toLowerCase())) {
    throw createError({ statusCode: 409, statusMessage: 'Bilibili browser handoff requires the matching immutable dispatch' })
  }
  return {
    assets: pack.assetIds.map((assetId) => {
      const asset = campaign.assets.find(candidate => candidate.assetId === assetId)!
      return { assetId, downloadUrl: `/api/drive/items/${encodeURIComponent(assetId)}/download`, label: asset.label, sha256: asset.sha256! }
    }),
    attemptId: input.attemptId,
    campaignRevision: campaign.revision,
    detail: '在创作中心上传固定成片与封面。上传完成、存草稿或审核中均不算已发布；确认公开视频可访问后回写 BV 链接。结果不明时先核对稿件管理，不要重复投稿。',
    outcome: 'handoff',
    postText: pack.body,
    receiptId: input.receiptId,
    tags: pack.tags,
    targetUrl: 'https://member.bilibili.com/platform/upload/video/frame',
    title: pack.title,
  }
}
