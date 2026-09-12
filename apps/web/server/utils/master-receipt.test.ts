import type { Campaign } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { importMasterReceipt } from './master-receipt'
import { masterReceiptSchema } from './studio-schemas'

const campaign: Campaign = {
  id: 'test',
  assets: [],
  revision: 1,
  stage: 'recorded',
  title: 'Test',
  summary: 'Test',
  projectUrl: 'https://example.com',
  nextAction: 'Review',
  targetPlatforms: ['bilibili'],
  publications: [{ platform: 'bilibili', status: 'approved', approval: {
    approvalId: 'approval',
    assetHashes: {},
    approvedAt: '2026-09-12T00:00:00Z',
    approvedBy: 'user',
    campaignRevision: 1,
    expiresAt: '2099-01-01T00:00:00Z',
    packHash: 'c'.repeat(64),
    platform: 'bilibili',
  } }],
  createdAt: '2026-09-12T00:00:00Z',
  updatedAt: '2026-09-12T00:00:00Z',
}
function receipt() {
  const doc = { label: 'Master', markdown: '00:00–00:10 Opening' }
  return masterReceiptSchema.parse({
    campaignId: 'test',
    assets: [
      { assetId: 'itm_master', provider: 'drive', kind: 'video', label: 'Master', sha256: 'a'.repeat(64) },
      { assetId: 'itm_audio', provider: 'drive', kind: 'audio', label: 'Narration', sha256: 'b'.repeat(64) },
    ],
    content: {
      expectedRevision: 1,
      expectedSourceRevision: 0,
      brief: doc,
      script: doc,
      storyboard: doc,
      variants: [],
      videoPreviews: [{ id: 'master', label: 'Master', assetId: 'itm_master', artifactRef: 'itm_master', aspectRatio: '16:9', durationMs: 10000, status: 'ready' }],
    },
  })
}
describe('master receipt import', () => {
  it('updates source and all asset references together, invalidating previous approvals', () => {
    const update = importMasterReceipt(campaign, receipt())
    expect(update.content.sourceRevision).toBe(1)
    expect(update.content.script.sourceRevision).toBe(1)
    expect(update.content.videoPreviews[0]?.sourceRevision).toBe(1)
    expect(update.assets).toHaveLength(2)
    expect(update.publications[0]?.status).not.toBe('approved')
    expect(campaign.assets).toEqual([])
  })
  it('rejects stale source, campaign revision, and a receipt for another campaign', () => {
    for (const input of [
      { ...receipt(), campaignId: 'other' },
      { ...receipt(), content: { ...receipt().content, expectedRevision: 2 } },
      { ...receipt(), content: { ...receipt().content, expectedSourceRevision: 2 } },
    ]) expect(() => importMasterReceipt(campaign, input)).toThrow()
  })
  it('rejects duplicate references and masters without a corresponding video asset', () => {
    const input = receipt()
    expect(masterReceiptSchema.safeParse({ ...input, assets: [input.assets[0], input.assets[0]] }).success).toBe(false)
    expect(masterReceiptSchema.safeParse({ ...input, assets: [input.assets[1]] }).success).toBe(false)
  })
  it('rejects immutable asset conflicts and preserves unrelated existing assets', () => {
    const input = receipt()
    expect(() => importMasterReceipt({ ...campaign, assets: [{ ...input.assets[0]!, sha256: 'c'.repeat(64) }] }, input)).toThrow('immutable')
    const existing = { ...input.assets[1]!, assetId: 'itm_existing' }
    expect(importMasterReceipt({ ...campaign, assets: [existing] }, input).assets).toContainEqual(existing)
  })
})
