import type { Campaign, CampaignArchiveRecord, PlatformId } from '@yunyoujun/studio-core'
import { createError } from 'h3'
import { prepareCampaignPublication } from './studio-workflows'

export function prepareArchivedCaption(campaign: Campaign, archive: Pick<CampaignArchiveRecord, 'campaignId' | 'status' | 'deliverables'>, platform: PlatformId, expectedContentHash: string, body: string) {
  const publication = campaign.publications.find(item => item.platform === platform)
  const deliverable = archive.deliverables.find(item => item.platform === platform)
  const pack = publication?.pack
  if (archive.campaignId !== campaign.id || archive.status !== 'pending_approval' || publication?.status === 'published')
    throw createError({ statusCode: 409, statusMessage: 'Only an unpublished pending review can be edited' })
  if (!pack || !deliverable || pack.contentHash !== expectedContentHash)
    throw createError({ statusCode: 409, statusMessage: '简介已有更新，请打开最新草稿后再编辑。' })
  if (!body.trim() || body.trim().length > 120000)
    throw createError({ statusCode: 400, statusMessage: '简介不能为空，且不能超过 120000 字。' })
  return prepareCampaignPublication(campaign, campaign.revision, platform, { ...pack, body: body.trim() })
}
