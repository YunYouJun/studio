import type { Campaign } from './types'
import { describe, expect, it } from 'vitest'
import { getCampaignWorkbenchView, getQueuedCampaigns, getQueueRankForInsertion } from './planning'

function createCampaign(id: string, stage: Campaign['stage'], queueRank?: number): Campaign {
  return {
    assets: [],
    createdAt: `2026-08-15T00:00:0${id.length}.000Z`,
    id,
    nextAction: '',
    projectUrl: `https://example.com/${id}`,
    publications: [],
    ...(queueRank === undefined ? {} : { queueRank }),
    revision: 1,
    stage,
    summary: '',
    targetPlatforms: [],
    title: id,
    updatedAt: '2026-08-15T00:00:00.000Z',
  }
}

describe('campaign planning', () => {
  it('maps lifecycle stages onto the three workbench views', () => {
    expect(getCampaignWorkbenchView('candidate')).toBe('planning')
    expect(getCampaignWorkbenchView('recorded')).toBe('production')
    expect(getCampaignWorkbenchView('archived')).toBe('complete')
  })

  it('sorts the global queue by explicit rank', () => {
    const campaigns = [
      createCampaign('last', 'queued', 3072),
      createCampaign('candidate', 'candidate'),
      createCampaign('first', 'queued', 1024),
    ]
    expect(getQueuedCampaigns(campaigns).map(campaign => campaign.id)).toEqual(['first', 'last'])
  })

  it('calculates stable insertion ranks without rewriting neighboring campaigns', () => {
    const campaigns = [
      createCampaign('first', 'queued', 1024),
      createCampaign('second', 'queued', 2048),
    ]
    expect(getQueueRankForInsertion(campaigns)).toBe(3072)
    expect(getQueueRankForInsertion(campaigns, { beforeCampaignId: 'first' })).toBe(0)
    expect(getQueueRankForInsertion(campaigns, { beforeCampaignId: 'second' })).toBe(1536)
  })
})
