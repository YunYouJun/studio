import type { Campaign, CampaignCoverReceipt } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import {
  approveCampaignPublications,
  attachCampaignAsset,
  importCampaignCovers,
  prepareCampaignPublication,
  recordCampaignPublication,
} from './studio-workflows'

function createCampaign(): Campaign {
  return {
    assets: [{
      assetId: 'drive-ak-ui-video',
      kind: 'video',
      label: '45 second demo',
      provider: 'drive',
      sha256: 'a'.repeat(64),
    }],
    createdAt: '2026-08-05T00:00:00.000Z',
    id: 'ak-ui-launch',
    nextAction: 'Prepare publication packs',
    projectUrl: 'https://github.com/YunYouJun/ak-ui',
    publications: [{ platform: 'x', status: 'planned' }],
    revision: 3,
    stage: 'recorded',
    summary: 'Arknights-inspired CSS interface modules.',
    targetPlatforms: ['x'],
    title: 'ak-ui launch',
    updatedAt: '2026-08-05T00:00:00.000Z',
  }
}

describe('studio publication workflow', () => {
  function createPreparedXiaohongshuCampaign(): Campaign {
    const campaign = {
      ...createCampaign(),
      publications: [{ platform: 'xiaohongshu' as const, status: 'planned' as const }],
      targetPlatforms: ['xiaohongshu' as const],
    }
    const prepared = prepareCampaignPublication(campaign, 3, 'xiaohongshu', {
      assetIds: ['drive-ak-ui-video'],
      body: '一套可审计的创作者发布工作流。',
      coverText: '我把发布流程做成了工作台',
      ctaText: '你最想先看到哪个工作流？',
      format: 'video-note',
      summary: '核对首帧、正文事实和互动问题',
      tags: ['独立开发', '创作工具'],
      title: '我为自己的内容发布做了一个工作台',
    }, new Date('2026-08-05T00:30:00.000Z'))

    return { ...campaign, publications: prepared.publications, revision: 4 }
  }

  it('prepares an immutable pack from attached assets', () => {
    const update = prepareCampaignPublication(createCampaign(), 3, 'x', {
      artifactRef: 'drive://ak-ui/x-pack.json',
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back after six years.',
      summary: 'X launch post',
      tags: ['opensource', 'css'],
      title: 'ak-ui is back',
    }, new Date('2026-08-05T01:00:00.000Z'))

    expect(update.publications[0]).toMatchObject({
      pack: {
        contentHash: expect.stringMatching(/^[a-f\d]{64}$/),
        preparedAt: '2026-08-05T01:00:00.000Z',
        sourceRevision: 3,
      },
      status: 'ready',
    })
  })

  it('creates an expiring approval bound to the next campaign revision', () => {
    const prepared = prepareCampaignPublication(createCampaign(), 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back after six years.',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    })
    const campaign = { ...createCampaign(), publications: prepared.publications, revision: 4 }
    const update = approveCampaignPublications(campaign, 4, ['x'], 'yunyoujun', {
      now: new Date('2026-08-05T01:00:00.000Z'),
      ttlMs: 15 * 60 * 1000,
    })

    expect(update.publications[0]).toMatchObject({
      approval: {
        assetHashes: { 'drive-ak-ui-video': 'a'.repeat(64) },
        approvedBy: 'yunyoujun',
        campaignRevision: 5,
        expiresAt: '2026-08-05T01:15:00.000Z',
      },
      status: 'approved',
    })
  })

  it('rejects assets that are not integrity-pinned', () => {
    const campaign = createCampaign()

    expect(() => attachCampaignAsset(campaign, 3, {
      assetId: 'drive-cover',
      kind: 'cover',
      label: 'Cover',
      provider: 'drive',
    })).toThrow('Asset SHA-256 is required')
  })

  it('rejects an incomplete Xiaohongshu pack before it becomes ready', () => {
    const campaign = {
      ...createCampaign(),
      publications: [{ platform: 'xiaohongshu' as const, status: 'planned' as const }],
      targetPlatforms: ['xiaohongshu' as const],
    }

    expect(() => prepareCampaignPublication(campaign, 3, 'xiaohongshu', {
      assetIds: [],
      body: 'Incomplete note body',
      summary: 'Incomplete pack',
      tags: [],
      title: 'Incomplete note',
    })).toThrow('Xiaohongshu publication pack is missing: format, coverText, ctaText, tags, assetIds')
  })

  it('records an approved Xiaohongshu publication and advances the campaign', () => {
    const prepared = createPreparedXiaohongshuCampaign()
    const approved = approveCampaignPublications(prepared, 4, ['xiaohongshu'], 'yunyoujun', {
      now: new Date('2026-08-05T01:00:00.000Z'),
    })
    const campaign = { ...prepared, publications: approved.publications, revision: 5 }

    const update = recordCampaignPublication(campaign, 5, 'xiaohongshu', {
      contentId: 'note-123',
      publishedAt: '2026-08-05T01:10:00.000Z',
      url: 'https://www.xiaohongshu.com/explore/note-123',
    }, new Date('2026-08-05T01:10:00.000Z'))

    expect(update).toMatchObject({
      nextAction: '安排 24 小时首轮反馈采集',
      publications: [{
        contentId: 'note-123',
        platform: 'xiaohongshu',
        status: 'published',
        url: 'https://www.xiaohongshu.com/explore/note-123',
      }],
      stage: 'published',
    })
  })

  it('rejects publication recording without a current approval', () => {
    const campaign = createPreparedXiaohongshuCampaign()

    expect(() => recordCampaignPublication(campaign, 4, 'xiaohongshu', {
      publishedAt: '2026-08-05T01:10:00.000Z',
      url: 'https://www.xiaohongshu.com/explore/note-123',
    }, new Date('2026-08-05T01:10:00.000Z'))).toThrow('Publication approval is not valid: approval_missing')
  })

  it('rejects publication recording after approval expires or the campaign changes', () => {
    const prepared = createPreparedXiaohongshuCampaign()
    const approved = approveCampaignPublications(prepared, 4, ['xiaohongshu'], 'yunyoujun', {
      now: new Date('2026-08-05T01:00:00.000Z'),
      ttlMs: 15 * 60 * 1000,
    })
    const campaign = { ...prepared, publications: approved.publications, revision: 5 }
    const receipt = {
      publishedAt: '2026-08-05T01:20:00.000Z',
      url: 'https://www.xiaohongshu.com/explore/note-123',
    }

    expect(() => recordCampaignPublication(campaign, 5, 'xiaohongshu', receipt, new Date('2026-08-05T01:20:00.000Z')))
      .toThrow('Publication approval is not valid: approval_expired')
    expect(() => recordCampaignPublication({ ...campaign, revision: 6 }, 6, 'xiaohongshu', receipt, new Date('2026-08-05T01:10:00.000Z')))
      .toThrow('Publication approval is not valid: campaign_changed')
  })

  it('invalidates older approvals when a new approval changes the campaign revision', () => {
    const campaign = createCampaign()
    const xPack = prepareCampaignPublication(campaign, 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'X launch post',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    }).publications[0]?.pack
    const bilibiliPack = {
      ...xPack!,
      contentHash: 'b'.repeat(64),
      summary: 'Bilibili launch post',
      title: 'ak-ui 六年后回归',
    }
    const firstApproval = approveCampaignPublications({
      ...campaign,
      publications: [
        { pack: xPack, platform: 'x', status: 'ready' },
        { pack: bilibiliPack, platform: 'bilibili', status: 'ready' },
      ],
      revision: 4,
      targetPlatforms: ['x', 'bilibili'],
    }, 4, ['x'], 'yunyoujun')

    const secondApproval = approveCampaignPublications({
      ...campaign,
      publications: firstApproval.publications,
      revision: 5,
      targetPlatforms: ['x', 'bilibili'],
    }, 5, ['bilibili'], 'yunyoujun')

    expect(secondApproval.publications[0]).toMatchObject({ platform: 'x', status: 'ready' })
    expect(secondApproval.publications[0]).not.toHaveProperty('approval')
    expect(secondApproval.publications[1]).toMatchObject({
      approval: { campaignRevision: 6 },
      platform: 'bilibili',
      status: 'approved',
    })
  })

  it('imports generated platform covers through one versioned receipt', () => {
    const campaign = createCampaign()
    const prepared = prepareCampaignPublication({
      ...campaign,
      publications: [
        { platform: 'bilibili', status: 'planned' },
        { platform: 'douyin', status: 'planned' },
      ],
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, 'bilibili', {
      assetIds: ['drive-ak-ui-video'],
      body: 'Bilibili launch post',
      coverText: '一次生成四个平台封面',
      summary: 'Bilibili launch post',
      tags: ['opensource'],
      title: 'Studio 多平台封面',
    }, new Date('2026-08-05T01:00:00.000Z'))
    const preparedAll = prepareCampaignPublication({
      ...campaign,
      publications: prepared.publications,
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, 'douyin', {
      assetIds: ['drive-ak-ui-video'],
      body: 'Douyin launch post',
      coverText: '一套素材适配多平台',
      summary: 'Douyin launch post',
      tags: ['opensource'],
      title: 'Studio 多平台封面',
    }, new Date('2026-08-05T01:00:00.000Z'))
    const receipt: CampaignCoverReceipt = {
      schemaVersion: 1,
      kind: 'campaign-cover-generation',
      campaignId: campaign.id,
      sourceRevision: 3,
      generator: {
        id: 'everything-generator/cover-generator',
        version: 'cover-document-v2',
      },
      projectRef: 'https://drive.yunle.fun/covers/ak-ui/cover.json',
      manifestRef: 'https://drive.yunle.fun/covers/ak-ui/manifest.json',
      outputs: [
        {
          platform: 'bilibili',
          asset: {
            assetId: 'drive-ak-ui-cover-bilibili',
            kind: 'cover',
            label: 'Bilibili cover',
            provider: 'drive',
            sha256: 'b'.repeat(64),
          },
          auditRef: 'https://drive.yunle.fun/covers/ak-ui/bilibili-audit.md',
          height: 717,
          templateId: 'bilibili-focus-v1',
          width: 1146,
        },
        {
          platform: 'douyin',
          asset: {
            assetId: 'drive-ak-ui-cover-douyin',
            kind: 'cover',
            label: 'Douyin cover',
            provider: 'drive',
            sha256: 'c'.repeat(64),
          },
          auditRef: 'https://drive.yunle.fun/covers/ak-ui/douyin-audit.md',
          height: 1440,
          templateId: 'douyin-focus-v1',
          width: 1080,
        },
      ],
      warnings: [],
    }

    const update = importCampaignCovers({
      ...campaign,
      publications: preparedAll.publications,
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, receipt, new Date('2026-08-05T02:00:00.000Z'))

    expect(update.assets.map(asset => asset.assetId)).toEqual([
      'drive-ak-ui-video',
      'drive-ak-ui-cover-bilibili',
      'drive-ak-ui-cover-douyin',
    ])
    expect(update.publications).toEqual(expect.arrayContaining([
      expect.objectContaining({
        platform: 'bilibili',
        status: 'ready',
        pack: expect.objectContaining({
          artifactRef: receipt.manifestRef,
          assetIds: ['drive-ak-ui-video', 'drive-ak-ui-cover-bilibili'],
          coverProjectRef: receipt.projectRef,
          preparedAt: '2026-08-05T02:00:00.000Z',
        }),
      }),
      expect.objectContaining({
        platform: 'douyin',
        status: 'ready',
        pack: expect.objectContaining({
          assetIds: ['drive-ak-ui-video', 'drive-ak-ui-cover-douyin'],
          coverProjectRef: receipt.projectRef,
        }),
      }),
    ]))
    expect(update.nextAction).toContain('人工批准')
  })
})
