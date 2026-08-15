import type { Campaign } from './types'
import { describe, expect, it } from 'vitest'
import { calculateWorkbenchMetrics, createWorkbenchSnapshot } from './snapshot'

describe('calculateWorkbenchMetrics', () => {
  it('counts active campaigns, publish-ready work and recorded links', () => {
    const campaigns: Campaign[] = [
      {
        id: 'one',
        title: 'One',
        summary: 'One',
        projectUrl: 'https://example.com/one',
        stage: 'recorded',
        targetPlatforms: ['bilibili'],
        assets: [],
        createdAt: '2026-08-03T00:00:00+08:00',
        publications: [{ platform: 'bilibili', status: 'published', url: 'https://example.com/video' }],
        nextAction: 'Publish',
        revision: 1,
        updatedAt: '2026-08-03T00:00:00+08:00',
      },
      {
        id: 'two',
        title: 'Two',
        summary: 'Two',
        projectUrl: 'https://example.com/two',
        stage: 'measuring',
        targetPlatforms: ['x'],
        assets: [],
        createdAt: '2026-08-03T00:00:00+08:00',
        publications: [{ platform: 'x', status: 'planned' }],
        nextAction: 'Review',
        revision: 1,
        updatedAt: '2026-08-03T00:00:00+08:00',
      },
    ]

    expect(calculateWorkbenchMetrics(campaigns)).toEqual({
      activeCampaigns: 1,
      candidateCampaigns: 0,
      queuedCampaigns: 0,
      readyToPublish: 1,
      recordedLinks: 1,
    })
  })

  it('includes the default personal content series in preview snapshots', () => {
    expect(createWorkbenchSnapshot().series).toEqual([
      expect.objectContaining({
        id: 'xiaoyun-dream-workshop',
        title: '小云梦工坊',
      }),
    ])
  })
})
