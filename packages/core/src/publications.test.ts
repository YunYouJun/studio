import type { Campaign } from './types'
import { describe, expect, it } from 'vitest'
import {
  PLATFORM_DEFAULT_PUBLISHING_WINDOWS_UTC8,
  PLATFORM_IDS,
} from './constants'
import {
  getMissingPublicationPackFields,
  getPublicationQueueBlockers,
  getPublicationWaveIndex,
  getXiaohongshuAntiDiversionViolations,
  invalidatePublicationApprovals,
  isPublicationApprovedForPublish,
  isPublicationQueueUnlocked,
} from './publications'

function createApprovedCampaign(): Campaign {
  return {
    assets: [],
    createdAt: '2026-08-05T00:00:00.000Z',
    id: 'ak-ui-launch',
    nextAction: 'Publish approved content',
    projectUrl: 'https://github.com/YunYouJun/ak-ui',
    publications: [
      {
        approval: {
          approvalId: 'approval-1',
          assetHashes: {},
          approvedAt: '2026-08-05T01:00:00.000Z',
          approvedBy: 'yunyoujun',
          campaignRevision: 4,
          expiresAt: '2026-08-05T02:00:00.000Z',
          packHash: 'a'.repeat(64),
          platform: 'x',
        },
        pack: {
          assetIds: [],
          body: 'ak-ui is back.',
          contentHash: 'a'.repeat(64),
          preparedAt: '2026-08-05T00:30:00.000Z',
          sourceRevision: 3,
          summary: 'X launch post',
          tags: ['opensource'],
          title: 'ak-ui is back',
        },
        platform: 'x',
        status: 'approved',
      },
    ],
    revision: 4,
    stage: 'recorded',
    summary: 'Arknights-inspired CSS interface modules.',
    targetPlatforms: ['x'],
    title: 'ak-ui launch',
    updatedAt: '2026-08-05T01:00:00.000Z',
  }
}

describe('publication approval gate', () => {
  it('requires ordered assets for an explicit Bilibili dynamic pack', () => {
    expect(getMissingPublicationPackFields('bilibili', {
      assetIds: [],
      format: 'dynamic',
      tags: ['AI编程'],
    })).toEqual(['assetIds'])
    expect(getMissingPublicationPackFields('bilibili', {
      assetIds: ['drive-slide-1', 'drive-slide-2'],
      format: 'dynamic',
      tags: ['AI编程'],
    })).toEqual([])
  })

  it('keeps legacy Bilibili video packs readable before they choose a format', () => {
    expect(getMissingPublicationPackFields('bilibili', {
      assetIds: ['drive-cover'],
      tags: ['AI编程'],
    })).toEqual([])
  })

  it.each(['qzone', 'wechat_moments'] as const)('requires a dynamic format and ordered media for %s', (platform) => {
    expect(getMissingPublicationPackFields(platform, {
      assetIds: [],
      tags: [],
    })).toEqual(['format', 'assetIds'])
    expect(getMissingPublicationPackFields(platform, {
      assetIds: ['drive-slide-1'],
      format: 'dynamic',
      tags: [],
    })).toEqual([])
  })

  it('allows an unchanged, unexpired approved publication', () => {
    const campaign = createApprovedCampaign()

    expect(isPublicationApprovedForPublish(campaign, 'x', new Date('2026-08-05T01:30:00.000Z'))).toEqual({ approved: true })
  })

  it('rejects approval after the campaign revision changes', () => {
    const campaign = { ...createApprovedCampaign(), revision: 5 }

    expect(isPublicationApprovedForPublish(campaign, 'x', new Date('2026-08-05T01:30:00.000Z'))).toEqual({
      approved: false,
      reason: 'campaign_changed',
    })
  })

  it('removes approvals and returns prepared packs to review', () => {
    const campaign = createApprovedCampaign()
    const [publication] = invalidatePublicationApprovals(campaign.publications)

    expect(publication).not.toHaveProperty('approval')
    expect(publication).toMatchObject({ platform: 'x', status: 'ready' })
  })

  it('preserves the approval audit state of an already published platform', () => {
    const campaign = createApprovedCampaign()
    campaign.publications[0]!.status = 'published'
    const [publication] = invalidatePublicationApprovals(campaign.publications)

    expect(publication).toMatchObject({
      approval: expect.any(Object),
      platform: 'x',
      status: 'published',
    })
  })

  it('rejects an approval that does not cover the exact pack asset set', () => {
    const campaign = createApprovedCampaign()
    const publication = campaign.publications[0]!
    publication.pack!.assetIds = ['drive-ak-ui-video']

    expect(isPublicationApprovedForPublish(campaign, 'x', new Date('2026-08-05T01:30:00.000Z'))).toEqual({
      approved: false,
      reason: 'asset_changed',
    })
  })

  it('rejects approval after the bound content source changes', () => {
    const campaign = createApprovedCampaign()
    campaign.content = {
      brief: { contentHash: 'b'.repeat(64), kind: 'brief', label: 'Brief', markdown: '# Brief', sourceRevision: 4 },
      contentHash: 'c'.repeat(64),
      script: { contentHash: 'b'.repeat(64), kind: 'script', label: 'Script', markdown: '# Script', sourceRevision: 4 },
      sourceRevision: 4,
      storyboard: { contentHash: 'b'.repeat(64), kind: 'storyboard', label: 'Storyboard', markdown: '# Storyboard', sourceRevision: 4 },
      updatedAt: '2026-08-05T01:00:00.000Z',
      variants: [],
      videoPreviews: [],
    }

    expect(isPublicationApprovedForPublish(campaign, 'x', new Date('2026-08-05T01:30:00.000Z'))).toEqual({
      approved: false,
      reason: 'source_changed',
    })
  })

  it('unlocks publication waves only after every earlier platform is published', () => {
    const campaign: Campaign = {
      ...createApprovedCampaign(),
      publicationQueue: [
        { id: 'wave-1', label: 'Short launch', platforms: ['x'] },
        { id: 'wave-2', label: 'Editorial', platforms: ['wechat_official', 'xiaohongshu'] },
        { id: 'wave-3', label: 'Video', platforms: ['douyin', 'bilibili'] },
      ],
      publications: [
        { platform: 'x', status: 'ready' },
        { platform: 'wechat_official', status: 'planned' },
        { platform: 'xiaohongshu', status: 'planned' },
        { platform: 'douyin', status: 'planned' },
        { platform: 'bilibili', status: 'planned' },
      ],
      targetPlatforms: ['x', 'wechat_official', 'xiaohongshu', 'douyin', 'bilibili'],
    }

    expect(getPublicationWaveIndex(campaign, 'xiaohongshu')).toBe(1)
    expect(getPublicationQueueBlockers(campaign, 'wechat_official')).toEqual(['x'])
    expect(getPublicationQueueBlockers(campaign, 'douyin')).toEqual(['x', 'wechat_official', 'xiaohongshu'])
    expect(isPublicationQueueUnlocked(campaign, 'x')).toBe(true)
    expect(isPublicationQueueUnlocked(campaign, 'douyin')).toBe(false)

    campaign.publications[0]!.status = 'published'
    expect(isPublicationQueueUnlocked(campaign, 'wechat_official')).toBe(true)
    expect(isPublicationQueueUnlocked(campaign, 'douyin')).toBe(false)

    campaign.publications[1]!.status = 'published'
    campaign.publications[2]!.status = 'published'
    expect(isPublicationQueueUnlocked(campaign, 'douyin')).toBe(true)
  })

  it('detects Xiaohongshu anti-diversion violations across copy fields', () => {
    expect(getXiaohongshuAntiDiversionViolations({
      title: '今天做了个小工具',
      body: '记录一下创作过程，欢迎在评论区聊聊想法。',
      coverText: '创作工作台实录',
      ctaText: '你平时最卡哪一步？',
      ctaUrl: 'https://yunyoujun.cn/studio',
      tags: ['独立开发', '创作工具'],
    })).toEqual([])

    const violations = getXiaohongshuAntiDiversionViolations({
      title: '访问 https://dao.yunle.fun 看源码',
      body: '详情去官网，或者看 github.com/YunYouJun/studio',
      coverText: '私信领链接',
      ctaText: '加微信进群',
      tags: ['app.yunle.fun'],
    })

    expect(violations).toEqual(expect.arrayContaining([
      { field: 'title', match: 'https://dao.yunle.fun', reason: 'external_url' },
      { field: 'body', match: '去官网', reason: 'off_platform_cta' },
      { field: 'body', match: 'github.com/YunYouJun/studio', reason: 'bare_domain' },
      { field: 'coverText', match: '私信领链接', reason: 'off_platform_cta' },
      { field: 'ctaText', match: '加微信', reason: 'contact_or_qr' },
      { field: 'tags', match: 'app.yunle.fun', reason: 'bare_domain' },
    ]))
  })

  it('masks email addresses so they do not emit duplicate bare_domain hits and scans ctaUrl when requested', () => {
    expect(getXiaohongshuAntiDiversionViolations({
      body: '联系 hello@example.com',
      ctaUrl: 'https://yunyoujun.cn/studio',
    })).toEqual([
      { field: 'body', match: 'hello@example.com', reason: 'contact_or_qr' },
    ])

    expect(getXiaohongshuAntiDiversionViolations({
      ctaUrl: 'https://yunyoujun.cn/studio',
    }, { includeCtaUrl: true })).toEqual([
      { field: 'ctaUrl', match: 'https://yunyoujun.cn/studio', reason: 'external_url' },
    ])

    expect(getXiaohongshuAntiDiversionViolations({
      title: '小云梦工坊交流群聊天记录',
      body: '欢迎大家在群聊里交流，别提粉丝群或进群，也不要写 foo.site 或 💬 小云工坊群 (128)。但可以说群友误会。',
    })).toEqual([
      { field: 'title', match: '交流群', reason: 'contact_or_qr' },
      { field: 'body', match: 'foo.site', reason: 'bare_domain' },
      { field: 'body', match: '群聊', reason: 'contact_or_qr' },
      { field: 'body', match: '粉丝群', reason: 'contact_or_qr' },
      { field: 'body', match: '进群', reason: 'contact_or_qr' },
      { field: 'body', match: '小云工坊群 (128)', reason: 'contact_or_qr' },
    ])

    expect(getXiaohongshuAntiDiversionViolations({
      title: '群友以为是真人配音',
      body: '参数温度 (0.62) 实测记录 (2026)',
    })).toEqual([])
  })

  it('defines default UTC+8 publishing windows for every PlatformId', () => {
    for (const platform of PLATFORM_IDS) {
      const window = PLATFORM_DEFAULT_PUBLISHING_WINDOWS_UTC8[platform]
      expect(window.startMinute).toBeGreaterThanOrEqual(0)
      expect(window.endMinute).toBeGreaterThan(window.startMinute)
      expect(window.endMinute).toBeLessThanOrEqual(24 * 60)
    }
    expect(PLATFORM_DEFAULT_PUBLISHING_WINDOWS_UTC8.x.daysOfWeek).toEqual([2, 3, 4])
  })
})
