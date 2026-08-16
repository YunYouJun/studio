import type { Campaign, Publication } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { createXBrowserHandoff, resolveXReplyTarget } from './x-browser-handoff'

describe('x browser handoff', () => {
  it('normalizes an X or legacy Twitter status URL into a safe reply target', () => {
    expect(resolveXReplyTarget('https://twitter.com/YunYouJun/status/2088996001109696861?ref=share')).toEqual({
      contentId: '2088996001109696861',
      url: 'https://x.com/YunYouJun/status/2088996001109696861',
    })
    expect(resolveXReplyTarget('https://example.com/YunYouJun/status/2088996001109696861')).toBeUndefined()
  })

  it('returns ordered integrity-pinned assets from an active dispatch', () => {
    const pack = {
      artifactRef: 'https://x.com/YunYouJun/status/2088996001109696861',
      assetIds: ['asset-2', 'asset-1'],
      body: 'Reply body',
      contentHash: 'a'.repeat(64),
      preparedAt: '2026-08-17T00:00:00.000Z',
      sourceRevision: 1,
      summary: 'Reply summary',
      tags: [],
      title: 'Reply title',
    }
    const publication: Publication = {
      dispatch: {
        adapter: 'x',
        assetHashes: { 'asset-1': '1'.repeat(64), 'asset-2': '2'.repeat(64) },
        attemptId: 'browser-1',
        packHash: pack.contentHash,
        sourceRevision: 1,
        startedAt: '2026-08-17T00:01:00.000Z',
        startedBy: 'yunyoujun',
        state: 'in_progress',
      },
      pack,
      platform: 'x',
      status: 'publishing',
    }
    const campaign = {
      assets: [
        { assetId: 'asset-1', kind: 'image', label: 'First', provider: 'drive', sha256: '1'.repeat(64) },
        { assetId: 'asset-2', kind: 'image', label: 'Second', provider: 'drive', sha256: '2'.repeat(64) },
      ],
      revision: 9,
    } as Campaign

    expect(createXBrowserHandoff({ campaign, publication, attemptId: 'browser-1', receiptId: 'receipt-1' })).toMatchObject({
      assets: [
        { assetId: 'asset-2', label: 'Second' },
        { assetId: 'asset-1', label: 'First' },
      ],
      campaignRevision: 9,
      outcome: 'handoff',
      replyToContentId: '2088996001109696861',
      targetUrl: 'https://x.com/YunYouJun/status/2088996001109696861',
    })
  })
})
