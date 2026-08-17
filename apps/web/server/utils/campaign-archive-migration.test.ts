import type { Campaign, ReceiptKind, StudioReceipt } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { createCampaignArchiveMigrationPlan } from './campaign-archive-migration'

function campaign(): Campaign {
  return {
    assets: [],
    createdAt: '2026-08-17T00:00:00.000Z',
    id: 'campaign-1',
    nextAction: 'Archive',
    projectUrl: 'https://example.com',
    publications: [{
      pack: {
        assetIds: [],
        body: 'Current body',
        contentHash: 'a'.repeat(64),
        preparedAt: '2026-08-17T00:00:00.000Z',
        sourceRevision: 1,
        summary: 'Summary',
        tags: [],
        title: 'Title',
      },
      platform: 'x',
      status: 'ready',
    }],
    revision: 8,
    stage: 'prepared',
    summary: 'Summary',
    targetPlatforms: ['x'],
    title: 'Campaign',
    updatedAt: '2026-08-17T01:00:00.000Z',
  }
}

function receipt(id: string, kind: ReceiptKind): StudioReceipt {
  return {
    artifacts: [],
    campaignId: 'campaign-1',
    createdAt: '2026-08-17T00:00:00.000Z',
    id,
    kind,
    outputs: [],
    requiresApproval: false,
    retryable: false,
    status: 'succeeded',
    summary: id,
    warnings: [],
  }
}

describe('createCampaignArchiveMigrationPlan', () => {
  it('extracts one mutable draft and discards only ordinary edit/notification history', () => {
    const plan = createCampaignArchiveMigrationPlan([campaign()], [
      receipt('edit', 'campaign_updated'),
      receipt('pack', 'publication_pack_prepared'),
      receipt('notification', 'notification'),
      receipt('approval', 'publication_approved'),
      receipt('published', 'publication_recorded'),
      receipt('failure', 'publication_dispatch'),
    ])

    expect(plan.drafts).toEqual([expect.objectContaining({
      campaignId: 'campaign-1',
      draftRevision: 1,
      publications: [expect.objectContaining({ platform: 'x' })],
    })])
    expect(plan.deletionCandidateReceiptIds).toEqual(['edit', 'notification', 'pack'])
    expect(plan.backup.receipts.map(item => item.id)).toEqual([
      'edit',
      'pack',
      'notification',
      'approval',
      'published',
      'failure',
    ])
  })

  it('rejects duplicate Campaign identities before producing a plan', () => {
    expect(() => createCampaignArchiveMigrationPlan([campaign(), campaign()], []))
      .toThrow('duplicate Campaign IDs')
  })
})
