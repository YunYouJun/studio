import type { Campaign } from './types'
import { describe, expect, it } from 'vitest'
import { getCampaignSourceRevision, hasAlignedCampaignContent, isPublicationPackCurrent } from './content'

function createCampaign(): Campaign {
  const sourceRevision = 2
  const document = {
    contentHash: 'a'.repeat(64),
    label: 'Document',
    markdown: '# Document',
    sourceRevision,
  }

  return {
    assets: [],
    content: {
      brief: { ...document, kind: 'brief' },
      contentHash: 'b'.repeat(64),
      script: { ...document, kind: 'script' },
      sourceRevision,
      storyboard: { ...document, kind: 'storyboard' },
      updatedAt: '2026-08-12T00:00:00.000Z',
      variants: [],
      videoPreviews: [],
    },
    createdAt: '2026-08-12T00:00:00.000Z',
    id: 'campaign',
    nextAction: 'Review content',
    projectUrl: 'https://example.com',
    publications: [{
      pack: {
        assetIds: [],
        body: 'Body',
        contentHash: 'c'.repeat(64),
        preparedAt: '2026-08-12T00:00:00.000Z',
        sourceRevision,
        summary: 'Summary',
        tags: [],
        title: 'Title',
      },
      platform: 'x',
      status: 'ready',
    }],
    revision: 9,
    stage: 'draft',
    summary: 'Summary',
    targetPlatforms: ['x'],
    title: 'Campaign',
    updatedAt: '2026-08-12T00:00:00.000Z',
  }
}

describe('campaign content source revisions', () => {
  it('uses the content source revision independently from campaign mutations', () => {
    const campaign = createCampaign()

    expect(getCampaignSourceRevision(campaign)).toBe(2)
    expect(hasAlignedCampaignContent(campaign)).toBe(true)
    expect(isPublicationPackCurrent(campaign, campaign.publications[0]!)).toBe(true)
  })

  it('detects stale platform packs', () => {
    const campaign = createCampaign()
    campaign.publications[0]!.pack!.sourceRevision = 1

    expect(isPublicationPackCurrent(campaign, campaign.publications[0]!)).toBe(false)
  })
})
