import type { CampaignSeriesRef } from '@yunyoujun/studio-core'
import { getNextSeriesEpisodeNumber } from '@yunyoujun/studio-core'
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
  const { seriesId, ...campaignInput } = input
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
  const campaign = await repository.createCampaign(user.uid, createCampaign({
    ...campaignInput,
    ...(series ? { series } : {}),
  }))
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId: campaign.id,
    kind: 'campaign_created',
    summary: `创建内容项目：${campaign.title}`,
  }))

  return { campaign, receipt }
})
