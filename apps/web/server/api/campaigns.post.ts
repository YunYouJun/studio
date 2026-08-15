import type { CampaignPublicationWave, CampaignSeriesRef } from '@yunyoujun/studio-core'
import { getCampaignProjectId, getNextSeriesEpisodeNumber, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler } from 'h3'
import { requireStudioPlanningActor } from '../utils/studio-auth'
import {
  createCampaign,
  createPlanningCampaign,
  createStudioReceipt,
} from '../utils/studio-factories'
import { resolveStudioProject } from '../utils/studio-projects'
import { getStudioRepository } from '../utils/studio-repository'
import { createCampaignSchema } from '../utils/studio-schemas'
import { readStudioBody } from '../utils/studio-validation'

export default defineEventHandler(async (event) => {
  const actor = await requireStudioPlanningActor(event)
  const input = await readStudioBody(event, createCampaignSchema)
  const { repository } = getStudioRepository(event)

  if (input.kind === 'candidate') {
    if (actor.source === 'automation' && !input.invocationId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Automation requires an invocation ID',
      })
    }
    if (input.invocationId) {
      const existingReceipt = await repository.getReceiptByInvocationId(actor.user.uid, input.invocationId)
      if (existingReceipt?.campaignId) {
        const existingCampaign = await repository.getCampaign(actor.user.uid, existingReceipt.campaignId)
        if (existingCampaign)
          return { campaign: existingCampaign, receipt: existingReceipt, replayed: true }
      }
    }

    const campaigns = await repository.listCampaigns(actor.user.uid)
    const project = await resolveStudioProject(repository, actor.user.uid, campaigns, input.project)
    const sourceCampaign = input.sourceCampaignId
      ? await repository.getCampaign(actor.user.uid, input.sourceCampaignId)
      : undefined
    if (input.sourceCampaignId && !sourceCampaign)
      throw createError({ statusCode: 404, statusMessage: 'Source campaign was not found' })
    if (sourceCampaign && getCampaignProjectId(sourceCampaign) !== project.id) {
      throw createError({ statusCode: 409, statusMessage: 'Source campaign must belong to the same project' })
    }

    let series: CampaignSeriesRef | undefined
    if (input.seriesId) {
      const existingSeries = await repository.getSeries(actor.user.uid, input.seriesId)
      if (!existingSeries)
        throw createError({ statusCode: 404, statusMessage: 'Content series was not found' })
      series = { seriesId: input.seriesId }
    }

    const campaign = await repository.createCampaign(actor.user.uid, createPlanningCampaign({
      projectId: project.id,
      projectUrl: project.canonicalUrl,
      promotionReason: input.promotionReason,
      ...(series ? { series } : {}),
      ...(input.sourceCampaignId ? { sourceCampaignId: input.sourceCampaignId } : {}),
      ...(input.targetDate ? { targetDate: input.targetDate } : {}),
      title: input.title,
    }))
    const receipt = await repository.createReceipt(actor.user.uid, createStudioReceipt({
      campaignId: campaign.id,
      ...(input.invocationId ? { invocationId: input.invocationId } : {}),
      kind: 'campaign_created',
      projectId: project.id,
      ...(actor.source === 'automation' ? { skillId: 'studio-campaign-planning' } : {}),
      summary: `加入宣传候选池：${campaign.title}`,
    }))
    return { campaign, project, receipt }
  }

  if (actor.source === 'automation') {
    throw createError({ statusCode: 403, statusMessage: 'Automation can create planning campaigns only' })
  }

  const { publishSequentially, seriesId, sourceCampaignId, ...campaignInput } = input
  const campaigns = await repository.listCampaigns(actor.user.uid)
  const sourceCampaign = sourceCampaignId
    ? await repository.getCampaign(actor.user.uid, sourceCampaignId)
    : undefined
  if (sourceCampaignId && !sourceCampaign)
    throw createError({ statusCode: 404, statusMessage: 'Source campaign was not found' })

  const project = await resolveStudioProject(repository, actor.user.uid, campaigns, {
    canonicalUrl: campaignInput.projectUrl,
    title: campaignInput.title,
  })
  let series: CampaignSeriesRef | undefined
  if (seriesId) {
    const existingSeries = await repository.getSeries(actor.user.uid, seriesId)
    if (!existingSeries)
      throw createError({ statusCode: 404, statusMessage: 'Content series was not found' })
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
  const campaign = await repository.createCampaign(actor.user.uid, createCampaign({
    ...campaignInput,
    projectId: project.id,
    ...(publicationQueue ? { publicationQueue } : {}),
    ...(series ? { series } : {}),
  }, sourceCampaign))
  const receipt = await repository.createReceipt(actor.user.uid, createStudioReceipt({
    campaignId: campaign.id,
    kind: 'campaign_created',
    projectId: project.id,
    summary: sourceCampaign
      ? `创建内容项目：${campaign.title}，复用 ${sourceCampaign.title} 的 SOURCE REV ${sourceCampaign.content?.sourceRevision ?? sourceCampaign.revision}`
      : `创建内容项目：${campaign.title}`,
  }))

  return { campaign, project, receipt }
})
