import type { Campaign, PublicationPack } from '@yunyoujun/studio-core'
import { describe, expect, it, vi } from 'vitest'
import { createFeishuApprovalCard, createFeishuArchiveApprovalCard, sendFeishuApprovalNotification } from './feishu-notifier'

const campaign: Campaign = {
  assets: [],
  createdAt: '2026-08-05T00:00:00.000Z',
  id: 'ak-ui-launch',
  nextAction: 'Approve publication pack',
  projectUrl: 'https://github.com/YunYouJun/ak-ui',
  publications: [{ platform: 'x', status: 'ready' }],
  revision: 4,
  stage: 'recorded',
  summary: 'Arknights-inspired CSS interface modules.',
  targetPlatforms: ['x'],
  title: 'ak-ui launch',
  updatedAt: '2026-08-05T00:00:00.000Z',
}

const pack: PublicationPack = {
  assetIds: [],
  body: 'ak-ui is back.',
  contentHash: 'a'.repeat(64),
  preparedAt: '2026-08-05T00:30:00.000Z',
  sourceRevision: 3,
  summary: 'Review the exact X launch copy.',
  tags: ['opensource'],
  title: 'ak-ui is back',
}

describe('feishu approval notifications', () => {
  it('builds a Studio-linked approval card', () => {
    const payload = createFeishuApprovalCard({
      appOrigin: 'https://studio.yunyoujun.cn',
      campaign,
      pack,
      platform: 'x',
    })

    expect(payload).toMatchObject({
      card: {
        body: {
          elements: expect.arrayContaining([
            expect.objectContaining({ element_id: 'open_approval', tag: 'button' }),
          ]),
        },
        header: { template: 'turquoise' },
        schema: '2.0',
      },
      msg_type: 'interactive',
    })
    expect(JSON.stringify(payload)).toContain('https://studio.yunyoujun.cn/publications?campaign=ak-ui-launch')
  })

  it('does not call the network when the bot is disabled', async () => {
    const fetcher = vi.fn()

    await expect(sendFeishuApprovalNotification('', {
      appOrigin: 'https://studio.yunyoujun.cn',
      campaign,
      pack,
      platform: 'x',
    }, fetcher)).resolves.toEqual({
      detail: 'Feishu bot webhook is not configured',
      status: 'disabled',
    })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('builds one archive-level approval card with a deep link', () => {
    const payload = createFeishuArchiveApprovalCard({
      appOrigin: 'https://studio.yunyoujun.cn',
      archive: {
        archiveId: 'archive-1',
        archiveVersion: '2026.08.17.1',
        bundleAssetId: 'bundle-1',
        bundleSha256: 'b'.repeat(64),
        campaignId: campaign.id,
        createdAt: '2026-08-17T00:00:00.000Z',
        deliverables: [{ assetHashes: {}, contentHash: 'a'.repeat(64), id: 'platform:x', kind: 'platform', platform: 'x', status: 'pending_approval' }],
        inputHash: 'c'.repeat(64),
        manifestHash: 'd'.repeat(64),
        provider: 'drive',
        schemaVersion: 1,
        status: 'pending_approval',
      },
      campaign,
    })
    expect(JSON.stringify(payload)).toContain('archive=archive-1')
    expect(JSON.stringify(payload)).toContain('归档 2026.08.17.1')
  })
})
