import type { Campaign, StudioProject } from './types'
import { describe, expect, it } from 'vitest'
import { createProjectIdFromUrl, mergeCampaignProjects, normalizeProjectUrl } from './projects'

function createCampaign(projectUrl: string): Campaign {
  return {
    assets: [],
    createdAt: '2026-08-15T00:00:00.000Z',
    id: 'campaign-1',
    nextAction: 'Prepare the brief',
    projectUrl,
    publications: [],
    revision: 1,
    stage: 'draft',
    summary: 'Verified facts',
    targetPlatforms: ['x'],
    title: 'Launch story',
    updatedAt: '2026-08-15T00:00:00.000Z',
  }
}

describe('studio projects', () => {
  it('normalizes trailing slashes and fragments before deriving identity', () => {
    expect(normalizeProjectUrl('https://GitHub.com/YunYouJun/studio/#readme'))
      .toBe('https://github.com/YunYouJun/studio')
    expect(createProjectIdFromUrl('https://github.com/YunYouJun/studio/'))
      .toBe(createProjectIdFromUrl('https://github.com/YunYouJun/studio'))
  })

  it('derives legacy projects while preserving stored project metadata', () => {
    const campaign = createCampaign('https://github.com/YunYouJun/studio')
    const stored: StudioProject = {
      aliases: [],
      canonicalUrl: campaign.projectUrl,
      createdAt: campaign.createdAt,
      id: createProjectIdFromUrl(campaign.projectUrl),
      revision: 2,
      title: 'YunYouJun Studio',
      updatedAt: campaign.updatedAt,
    }
    expect(mergeCampaignProjects([campaign], [stored])).toEqual([stored])
    expect(mergeCampaignProjects([campaign], [])[0]).toMatchObject({ title: 'studio' })
  })
})
