import type { CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { demoCampaigns } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { buildPublicationInstruction, getAutomaticPublication, isNativePublicationUrl } from './publication-automation'
import { beginCampaignPublicationDispatch, finishCampaignPublicationDispatch, prepareCampaignPublication } from './studio-workflows'

function fixture() {
  const base = { ...structuredClone(demoCampaigns[0]!), sourceRevision: 1, assets: [], targetPlatforms: ['douyin' as const], publicationQueue: undefined, publications: [{ platform: 'douyin' as const, status: 'planned' as const }] }
  const prepared = prepareCampaignPublication(base, base.revision, 'douyin', { assetIds: [], body: '作者录制的开头和结尾', summary: '原稿', tags: [], title: '原稿' })
  const campaign = { ...base, ...prepared }
  const archive = { archiveId: 'approved-archive', campaignId: campaign.id, status: 'approved', deliverables: [{ id: 'platform:douyin', kind: 'platform', platform: 'douyin', status: 'approved', contentHash: campaign.publications[0]!.pack!.contentHash }] } as CampaignArchiveRecord
  return { archive, campaign }
}

describe('automatic native publication', () => {
  it('rejects unapproved, changed and previously dispatched content', () => {
    const { archive, campaign } = fixture()
    expect(getAutomaticPublication(archive, campaign, 'douyin').pack?.body).toBe('作者录制的开头和结尾')
    archive.deliverables[0]!.status = 'pending_approval'
    expect(() => getAutomaticPublication(archive, campaign, 'douyin')).toThrow('批准')
    archive.deliverables[0]!.status = 'approved'
    archive.deliverables[0]!.contentHash = 'changed'
    expect(() => getAutomaticPublication(archive, campaign, 'douyin')).toThrow('归档')
  })

  it('locks concurrent and uncertain attempts without marking the video published', () => {
    const { archive, campaign } = fixture()
    const active = { ...campaign, ...beginCampaignPublicationDispatch(campaign, campaign.revision, 'douyin', 'owner', { archiveId: archive.archiveId, attemptId: 'codex-one' }), revision: campaign.revision + 1 }
    expect(active.publications[0]!.dispatch).toMatchObject({ adapter: 'douyin-browser', archiveId: archive.archiveId, state: 'in_progress' })
    expect(() => beginCampaignPublicationDispatch(active, active.revision, 'douyin', 'owner')).toThrow()
    expect(() => getAutomaticPublication(archive, active, 'douyin')).toThrow('不能重复')
    const unknown = { ...active, ...finishCampaignPublicationDispatch(active, active.revision, 'douyin', 'codex-one', { outcome: 'unknown', errorCode: 'MODERATION', errorMessage: '审核中' }) }
    expect(unknown.publications[0]!.status).toBe('publishing')
    expect(unknown.publications[0]!.url).toBeUndefined()
    expect(() => getAutomaticPublication(archive, unknown, 'douyin')).toThrow('不能重复')
    expect(() => finishCampaignPublicationDispatch(active, active.revision, 'douyin', 'wrong-attempt', { outcome: 'unknown', errorCode: 'NETWORK', errorMessage: '网络异常' })).toThrow('attempt')
  })

  it('binds the executor to the frozen copy and exact result endpoint', () => {
    const { archive } = fixture()
    const prompt = buildPublicationInstruction({ archive, platform: 'douyin', attemptId: 'codex-one', item: { id: 'platform:douyin', platform: 'douyin', title: '原稿', body: '前后原话', contentHash: 'hash', assets: [] } })
    expect(prompt).toContain('前后原话')
    expect(prompt).toContain(`/api/campaigns/${archive.campaignId}/publications/douyin/execution`)
    expect(prompt).toContain('Repeat immediately before clicking native Publish')
    expect(prompt).toContain('Never retry submission after unknown')
  })

  it('creates a reconciliation-only task that cannot resubmit an unknown result', () => {
    const { archive } = fixture()
    const prompt = buildPublicationInstruction({ archive, platform: 'douyin', attemptId: 'codex-one', reconcileOnly: true, item: { id: 'platform:douyin', platform: 'douyin', title: '原稿', body: '前后原话', contentHash: 'hash', assets: [] } })
    expect(prompt).toContain('Reconcile only')
    expect(prompt).toContain('Do not click Publish')
    expect(prompt).toContain('leave Studio unchanged')
    expect(prompt).not.toContain('Repeat immediately before clicking native Publish')
  })
})

it('accepts public work URLs but rejects creator pages and lookalike domains', () => {
  expect(isNativePublicationUrl('douyin', 'https://www.douyin.com/video/123456789')).toBe(true)
  expect(isNativePublicationUrl('xiaohongshu', 'https://www.xiaohongshu.com/explore/abcdef0123456789abcdef01')).toBe(true)
  expect(isNativePublicationUrl('bilibili', 'https://www.bilibili.com/video/BV11RY26oEs6')).toBe(true)
  for (const url of ['https://creator.douyin.com/creator-micro/home', 'https://www.douyin.com/', 'https://www.douyin.com.evil.test/video/123', 'http://www.douyin.com/video/123'])
    expect(isNativePublicationUrl('douyin', url)).toBe(false)
})
