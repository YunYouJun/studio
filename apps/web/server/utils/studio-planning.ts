import type { Campaign, PlatformId } from '@yunyoujun/studio-core'
import { getQueueRankForInsertion, invalidatePublicationApprovals } from '@yunyoujun/studio-core'

export interface StartCampaignInput {
  nextAction: string
  summary: string
  targetPlatforms: PlatformId[]
}

function assertPlanningCampaign(campaign: Campaign): void {
  if (campaign.stage !== 'candidate' && campaign.stage !== 'queued')
    throw new Error('Only planning campaigns can use this operation')
}

export function enqueuePlanningCampaign(
  campaign: Campaign,
  campaigns: Campaign[],
  beforeCampaignId?: string,
): Partial<Campaign> {
  assertPlanningCampaign(campaign)
  return {
    queueRank: getQueueRankForInsertion(campaigns, {
      ...(beforeCampaignId ? { beforeCampaignId } : {}),
      movingCampaignId: campaign.id,
    }),
    stage: 'queued',
  }
}

export function withdrawPlanningCampaign(campaign: Campaign): Partial<Campaign> {
  if (campaign.stage !== 'queued')
    throw new Error('Only queued campaigns can return to the candidate pool')
  return { queueRank: null, stage: 'candidate' }
}

export function updatePlanningCampaign(
  campaign: Campaign,
  input: { promotionReason?: string, targetDate?: string | null, title?: string },
): Partial<Campaign> {
  assertPlanningCampaign(campaign)
  return input
}

export function startPlanningCampaign(
  campaign: Campaign,
  input: StartCampaignInput,
  options: { episodeNumber?: number, sourceCampaign?: Campaign } = {},
): Partial<Campaign> {
  assertPlanningCampaign(campaign)
  const source = options.sourceCampaign
  return {
    ...(source?.assets.length ? { assets: source.assets.map(asset => ({ ...asset })) } : {}),
    ...(source?.content ? { content: structuredClone(source.content) } : {}),
    nextAction: input.nextAction,
    publications: input.targetPlatforms.map(platform => ({ platform, status: 'planned' })),
    queueRank: null,
    ...(campaign.series && options.episodeNumber
      ? { series: { ...campaign.series, episodeNumber: options.episodeNumber } }
      : {}),
    stage: 'draft',
    summary: input.summary,
    targetPlatforms: input.targetPlatforms,
  }
}

export function archiveCampaign(campaign: Campaign): Partial<Campaign> {
  if (campaign.stage === 'archived')
    throw new Error('Campaign is already archived')
  return {
    archivedFrom: campaign.stage,
    publications: invalidatePublicationApprovals(campaign.publications),
    queueRank: null,
    stage: 'archived',
  }
}
