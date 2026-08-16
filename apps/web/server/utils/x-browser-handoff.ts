import type { Campaign, Publication } from '@yunyoujun/studio-core'
import type { PublicationBrowserHandoffApiResult } from '../../shared/publication-adapters'
import { buildXPublicationText } from '@yunyoujun/studio-core'
import { createError } from 'h3'

interface XReplyTarget {
  contentId: string
  url: string
}

export function resolveXReplyTarget(value?: string): XReplyTarget | undefined {
  if (!value)
    return undefined
  let url: URL
  try {
    url = new URL(value)
  }
  catch {
    return undefined
  }
  if (!['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(url.hostname.toLowerCase()))
    return undefined
  const match = url.pathname.match(/^\/(\w{1,15})\/status\/(\d+)(?:\/|$)/u)
  if (!match)
    return undefined
  return {
    contentId: match[2] as string,
    url: `https://x.com/${match[1]}/status/${match[2]}`,
  }
}

export function createXBrowserHandoff(input: {
  campaign: Campaign
  publication: Publication
  attemptId: string
  receiptId: string
}): PublicationBrowserHandoffApiResult {
  const { campaign, publication } = input
  if (!publication.pack || publication.status !== 'publishing' || !publication.dispatch)
    throw createError({ statusCode: 409, statusMessage: 'X browser handoff requires an active immutable dispatch' })

  const replyTarget = resolveXReplyTarget(publication.pack.artifactRef)
  return {
    assets: publication.pack.assetIds.map((assetId) => {
      const asset = campaign.assets.find(candidate => candidate.assetId === assetId)
      if (!asset?.sha256)
        throw createError({ statusCode: 409, statusMessage: `X browser handoff asset ${assetId} is not integrity-pinned` })
      return {
        assetId,
        downloadUrl: `/api/drive/items/${encodeURIComponent(assetId)}/download`,
        label: asset.label,
        sha256: asset.sha256,
      }
    }),
    attemptId: input.attemptId,
    campaignRevision: campaign.revision,
    detail: replyTarget
      ? '最终批准已记录；请在原帖下回复并上传已固定素材，成功后写回回复 URL'
      : '最终批准已记录；请在 X 完成发布并写回 canonical URL',
    outcome: 'handoff',
    postText: buildXPublicationText(publication.pack),
    receiptId: input.receiptId,
    ...(replyTarget ? { replyToContentId: replyTarget.contentId } : {}),
    targetUrl: replyTarget?.url ?? 'https://x.com/compose/post',
  }
}
