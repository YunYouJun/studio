import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { createStudioReceipt } from '../../../utils/studio-factories'
import { getStudioRepository } from '../../../utils/studio-repository'
import { updateCampaignDistributionSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'
import { updateCampaignDistribution } from '../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, updateCampaignDistributionSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = updateCampaignDistribution(current, input.expectedRevision, input.publicationQueue)
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const queueLabel = campaign.publicationQueue
    ?.map(wave => wave.platforms.map(platform => PLATFORM_LABELS[platform]).join(' / '))
    .join(' → ')
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'campaign_updated',
    requiresApproval: true,
    status: 'requires_action',
    summary: `发布队列已更新：${queueLabel}`,
  }))

  return { campaign, receipt }
})
