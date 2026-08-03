import { describe, expect, it } from 'vitest'
import { createCampaign, createStudioReceipt } from './studio-factories'

describe('studio factories', () => {
  it('creates a campaign with one publication per selected platform', () => {
    const campaign = createCampaign({
      nextAction: 'Record the demo',
      projectUrl: 'https://github.com/YunYouJun/studio',
      summary: 'A creator operations workbench.',
      targetPlatforms: ['bilibili', 'douyin'],
      title: 'Studio launch',
    })

    expect(campaign.id).toMatch(/^studio-launch-/)
    expect(campaign.publications).toEqual([
      { platform: 'bilibili', status: 'planned' },
      { platform: 'douyin', status: 'planned' },
    ])
    expect(campaign.revision).toBe(1)
  })

  it('marks generated skill output as approval-gated', () => {
    const receipt = createStudioReceipt({
      campaignId: 'campaign-1',
      kind: 'skill_run',
      requiresApproval: true,
      skillId: 'publish-content',
      status: 'requires_action',
      summary: 'Draft package generated',
    })

    expect(receipt.requiresApproval).toBe(true)
    expect(receipt.id).toMatch(/^receipt-/)
  })
})
