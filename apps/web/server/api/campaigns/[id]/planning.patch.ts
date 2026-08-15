import { getCampaignProjectId, getNextSeriesEpisodeNumber } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { requireStudioPlanningActor } from '../../../utils/studio-auth'
import { createStudioReceipt } from '../../../utils/studio-factories'
import {
  archiveCampaign,
  enqueuePlanningCampaign,
  startPlanningCampaign,
  updatePlanningCampaign,
  withdrawPlanningCampaign,
} from '../../../utils/studio-planning'
import { getStudioRepository } from '../../../utils/studio-repository'
import { mutateCampaignPlanningSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  const actor = await requireStudioPlanningActor(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, mutateCampaignPlanningSchema)
  const { repository } = getStudioRepository(event)
  if (actor.source === 'automation' && !input.invocationId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Automation requires an invocation ID',
    })
  }
  if (input.invocationId) {
    const existingReceipt = await repository.getReceiptByInvocationId(actor.user.uid, input.invocationId)
    if (existingReceipt?.campaignId === campaignId) {
      const existingCampaign = await repository.getCampaign(actor.user.uid, campaignId)
      if (existingCampaign)
        return { campaign: existingCampaign, receipt: existingReceipt, replayed: true }
    }
  }

  const current = await repository.getCampaign(actor.user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  const campaigns = await repository.listCampaigns(actor.user.uid)

  let update
  let summary: string
  try {
    switch (input.action) {
      case 'enqueue':
      case 'move': {
        if (input.beforeCampaignId) {
          const target = campaigns.find(campaign => campaign.id === input.beforeCampaignId)
          if (!target || target.stage !== 'queued') {
            throw createError({ statusCode: 409, statusMessage: 'Queue insertion target is not queued' })
          }
        }
        update = enqueuePlanningCampaign(current, campaigns, input.beforeCampaignId)
        summary = input.beforeCampaignId
          ? `调整近期队列：${current.title}`
          : `排入近期队列尾部：${current.title}`
        break
      }
      case 'withdraw':
        update = withdrawPlanningCampaign(current)
        summary = `撤回候选池：${current.title}`
        break
      case 'update':
        update = updatePlanningCampaign(current, {
          ...(input.promotionReason !== undefined ? { promotionReason: input.promotionReason } : {}),
          ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
        })
        summary = `更新宣传企划：${input.title ?? current.title}`
        break
      case 'start': {
        const sourceCampaign = current.sourceCampaignId
          ? await repository.getCampaign(actor.user.uid, current.sourceCampaignId)
          : undefined
        if (current.sourceCampaignId && !sourceCampaign)
          throw createError({ statusCode: 409, statusMessage: 'Campaign source is no longer available' })
        const episodeNumber = current.series && !current.series.episodeNumber
          ? getNextSeriesEpisodeNumber(campaigns, current.series.seriesId)
          : current.series?.episodeNumber
        update = startPlanningCampaign(current, input, {
          ...(episodeNumber ? { episodeNumber } : {}),
          ...(sourceCampaign ? { sourceCampaign } : {}),
        })
        summary = `开始制作宣传企划：${current.title}`
        break
      }
      case 'archive':
        update = archiveCampaign(current)
        summary = `归档宣传企划：${current.title}`
        break
    }
  }
  catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error)
      throw error
    throw createError({
      statusCode: 409,
      statusMessage: error instanceof Error ? error.message : 'Campaign planning transition was rejected',
    })
  }

  const campaign = await repository.updateCampaign(actor.user.uid, campaignId, input.expectedRevision, update)
  const receipt = await repository.createReceipt(actor.user.uid, createStudioReceipt({
    campaignId,
    ...(input.invocationId ? { invocationId: input.invocationId } : {}),
    kind: input.action === 'start' ? 'campaign_started' : 'campaign_planning_updated',
    outputs: [
      { label: 'Action', value: input.action },
      { label: 'Campaign revision', value: String(campaign.revision) },
    ],
    projectId: getCampaignProjectId(campaign),
    ...(actor.source === 'automation' ? { skillId: 'studio-campaign-planning' } : {}),
    summary,
  }))

  return { campaign, receipt }
})
