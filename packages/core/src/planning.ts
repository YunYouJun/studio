import type { Campaign, CampaignStage, CampaignWorkbenchView } from './types'

const QUEUE_RANK_STEP = 1024

export function getCampaignWorkbenchView(stage: CampaignStage): CampaignWorkbenchView {
  if (stage === 'candidate' || stage === 'queued')
    return 'planning'
  if (stage === 'published' || stage === 'measuring' || stage === 'archived')
    return 'complete'
  return 'production'
}

export function getQueuedCampaigns<T extends Pick<Campaign, 'createdAt' | 'id' | 'queueRank' | 'stage'>>(campaigns: T[]): T[] {
  return campaigns
    .filter(campaign => campaign.stage === 'queued')
    .sort((left, right) => {
      const rankDifference = (left.queueRank ?? Number.MAX_SAFE_INTEGER) - (right.queueRank ?? Number.MAX_SAFE_INTEGER)
      if (rankDifference !== 0)
        return rankDifference
      return left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id)
    })
}

export function getQueueRankForInsertion(
  campaigns: Array<Pick<Campaign, 'createdAt' | 'id' | 'queueRank' | 'stage'>>,
  options: { beforeCampaignId?: string, movingCampaignId?: string } = {},
): number {
  const queue = getQueuedCampaigns(campaigns)
    .filter(campaign => campaign.id !== options.movingCampaignId)

  if (!queue.length)
    return QUEUE_RANK_STEP

  if (!options.beforeCampaignId)
    return (queue.at(-1)?.queueRank ?? 0) + QUEUE_RANK_STEP

  const beforeIndex = queue.findIndex(campaign => campaign.id === options.beforeCampaignId)
  if (beforeIndex === -1)
    throw new Error('Queue insertion target was not found')

  const nextRank = queue[beforeIndex]?.queueRank ?? QUEUE_RANK_STEP
  const previousRank = queue[beforeIndex - 1]?.queueRank
  return previousRank == null
    ? nextRank - QUEUE_RANK_STEP
    : previousRank + (nextRank - previousRank) / 2
}
