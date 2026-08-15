import type { Campaign } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import {
  archiveCampaign,
  enqueuePlanningCampaign,
  startPlanningCampaign,
  withdrawPlanningCampaign,
} from './studio-planning'

function createCampaign(id: string, stage: Campaign['stage'], queueRank?: number): Campaign {
  return {
    assets: [],
    createdAt: '2026-08-15T00:00:00.000Z',
    id,
    nextAction: '',
    projectId: 'project-1',
    projectUrl: 'https://example.com/project',
    promotionReason: 'A concrete reason',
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

describe('studio planning workflow', () => {
  it('enqueues at the tail and can withdraw without deleting history', () => {
    const first = createCampaign('first', 'queued', 1024)
    const candidate = createCampaign('candidate', 'candidate')
    expect(enqueuePlanningCampaign(candidate, [first, candidate])).toEqual({ queueRank: 2048, stage: 'queued' })
    expect(withdrawPlanningCampaign({ ...candidate, queueRank: 2048, stage: 'queued' })).toEqual({
      queueRank: null,
      stage: 'candidate',
    })
  })

  it('starts with confirmed execution facts and delayed series numbering', () => {
    const candidate = { ...createCampaign('episode', 'candidate'), series: { seriesId: 'dream-workshop' } }
    expect(startPlanningCampaign(candidate, {
      nextAction: 'Verify the demo path',
      summary: 'Verified project facts',
      targetPlatforms: ['bilibili'],
    }, { episodeNumber: 3 })).toMatchObject({
      nextAction: 'Verify the demo path',
      publications: [{ platform: 'bilibili', status: 'planned' }],
      series: { episodeNumber: 3, seriesId: 'dream-workshop' },
      stage: 'draft',
    })
  })

  it('archives without retaining a stale queue rank', () => {
    expect(archiveCampaign(createCampaign('queued', 'queued', 1024))).toMatchObject({
      archivedFrom: 'queued',
      queueRank: null,
      stage: 'archived',
    })
  })
})
