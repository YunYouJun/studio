import type { CampaignPublicationWave, CampaignSeriesRef } from '@yunyoujun/studio-core'
import { getNextSeriesEpisodeNumber, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../utils/studio-auth'
import { createCampaign, createStudioReceipt } from '../utils/studio-factories'
import { getStudioRepository } from '../utils/studio-repository'
import { createCampaignSchema } from '../utils/studio-schemas'
import { readStudioBody } from '../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const input = await readStudioBody(event, createCampaignSchema)
  const { repository } = getStudioRepository(event)
  const { publishSequentially, seriesId, sourceCampaignId, ...campaignInput } = input
  const sourceCampaign = sourceCampaignId
    ? await repository.getCampaign(user.uid, sourceCampaignId)
    : undefined
  if (sourceCampaignId && !sourceCampaign)
    throw createError({ statusCode: 404, statusMessage: 'Source campaign was not found' })

  let series: CampaignSeriesRef | undefined
  if (seriesId) {
    const existingSeries = await repository.getSeries(user.uid, seriesId)
    if (!existingSeries)
      throw createError({ statusCode: 404, statusMessage: 'Content series was not found' })
    const campaigns = await repository.listCampaigns(user.uid)
    series = {
      episodeNumber: getNextSeriesEpisodeNumber(campaigns, seriesId),
      seriesId,
    }
  }
  const publicationQueue: CampaignPublicationWave[] | undefined = publishSequentially
    ? campaignInput.targetPlatforms.map((platform, index) => ({
        id: `wave-${index + 1}-${platform}`,
        label: `${index + 1}. ${PLATFORM_LABELS[platform]}`,
        platforms: [platform],
      }))
    : undefined
  const campaign = await repository.createCampaign(user.uid, createCampaign({
    ...campaignInput,
    ...(publicationQueue ? { publicationQueue } : {}),
    ...(series ? { series } : {}),
  }, sourceCampaign))
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId: campaign.id,
    kind: 'campaign_created',
    summary: sourceCampaign
      ? `创建内容项目：${campaign.title}，复用 ${sourceCampaign.title} 的 SOURCE REV ${sourceCampaign.content?.sourceRevision ?? sourceCampaign.revision}`
      : `创建内容项目：${campaign.title}`,
  }))

  return { campaign, receipt }
})
