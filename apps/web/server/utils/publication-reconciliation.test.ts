import type { Campaign, CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { createCampaignArchivePlan } from './campaign-archive'
import { bindPublishedArchive, reconcileBilibiliPublication, reconcilePublishedArchive } from './publication-reconciliation'
import { createPublicationPack } from './studio-factories'
import { campaignPublicationControlSchema } from './studio-schemas'

function fixture(): Campaign {
  return {
    id: 'episode',
    revision: 3,
    title: 'Episode',
    summary: 'Demo',
    projectUrl: 'https://example.com',
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
    stage: 'recorded',
    nextAction: 'Publish',
    targetPlatforms: ['bilibili'],
    assets: [{ assetId: 'itm_video', sha256: 'a'.repeat(64), kind: 'video', label: 'Master', provider: 'drive' }],
    publications: [{ platform: 'bilibili', status: 'ready', pack: createPublicationPack({
      title: 'Episode',
      summary: 'Demo',
      body: 'Published description',
      tags: ['UI'],
      format: 'video',
      coverText: 'Cover',
      assetIds: ['itm_video'],
    }, 3) }],
  }
}
const input = { expectedRevision: 3, publishedAt: '2026-09-10T00:00:00Z', recordedBy: 'owner', url: 'https://www.bilibili.com/video/BV1xx411c7mD' }

describe('existing publication reconciliation', () => {
  it('records a published fact without creating an approval or a dispatch', () => {
    const campaign = fixture()
    const publications = reconcileBilibiliPublication(campaign, input)
    expect(publications[0]).toMatchObject({ status: 'published', contentId: 'BV1xx411c7mD', reconciliation: { packHash: campaign.publications[0]!.pack!.contentHash, assetHashes: { itm_video: 'a'.repeat(64) } } })
    expect(publications[0]?.approval).toBeUndefined()
    expect(publications[0]?.dispatch).toBeUndefined()
    expect(campaignPublicationControlSchema.parse(publications[0]).reconciliation).toEqual(publications[0]?.reconciliation)
    expect(reconcileBilibiliPublication({ ...campaign, publications }, input)).toBe(publications)
    expect(() => reconcileBilibiliPublication({ ...campaign, publications }, { ...input, url: 'https://www.bilibili.com/video/BV1yy411c7mD' })).toThrow('already recorded')
  })
  it('rejects stale revisions, non-publication URLs and stale source packs', () => {
    expect(() => reconcileBilibiliPublication(fixture(), { ...input, expectedRevision: 2 })).toThrow('Campaign changed')
    expect(() => reconcileBilibiliPublication(fixture(), { ...input, url: 'https://member.bilibili.com/platform/upload/video/frame?draftId=1' })).toThrow('canonical')
    const campaign = fixture()
    campaign.publications[0]!.pack!.sourceRevision = 2
    expect(() => reconcileBilibiliPublication(campaign, input)).toThrow('current source')
  })
  it('backfills only the exact published asset set and source revision', () => {
    const campaign = fixture()
    campaign.publications = reconcileBilibiliPublication(campaign, input)
    const plan = createCampaignArchivePlan({ campaign, archiveId: 'archive-test', archiveVersion: '2026.09.11.1', platforms: ['bilibili'], contentRef: { branch: 'main', repository: 'owner/content', path: 'campaigns/episode', provider: 'git', commitSha: 'b'.repeat(40), treeSha: 'c'.repeat(40) } })
    const archive: CampaignArchiveRecord = { archiveId: 'archive-test', archiveVersion: '2026.09.11.1', campaignId: campaign.id, bundleAssetId: 'itm_bundle', bundleSha256: 'd'.repeat(64), contentRef: plan.manifest.contentRef, createdAt: plan.manifest.createdAt, sourceRevision: 3, inputHash: plan.inputHash, manifestHash: plan.manifestHash, provider: 'drive', schemaVersion: 1, status: 'pending_approval', deliverables: [{ id: 'platform:bilibili', platform: 'bilibili', kind: 'platform', status: 'pending_approval', contentHash: campaign.publications[0]!.pack!.contentHash, assetHashes: { itm_video: 'a'.repeat(64) } }] }
    const result = reconcilePublishedArchive(archive, campaign)
    expect(result.status).toBe('published')
    expect(result.approval).toBeUndefined()
    const linked = bindPublishedArchive(result, campaign)
    expect(linked[0]?.reconciliation?.archiveId).toBe(archive.archiveId)
    expect(bindPublishedArchive(result, { ...campaign, publications: linked })).toBe(linked)
    archive.deliverables[0]!.assetHashes.itm_video = 'e'.repeat(64)
    expect(() => reconcilePublishedArchive(archive, campaign)).toThrow('differs')
  })
})
