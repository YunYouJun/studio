import type { Campaign, CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import {
  approveCampaignArchive,
  assertCampaignArchiveCleanupEligible,
  assertCampaignPublicationAuthorizedByArchive,
  assertNoActivePublicationDispatch,
  consumeArchiveExecutionLease,
  isArchiveDeliverableExecutionAuthorized,
  issueArchiveExecutionLease,
  recordArchiveDeliverablePublished,
  rejectCampaignArchive,
  resolveRequiredSupersedesArchiveId,
} from './campaign-archive-workflows'
import { campaignArchiveRecordSchema } from './studio-schemas'

function archive(input: Partial<CampaignArchiveRecord> = {}): CampaignArchiveRecord {
  return {
    archiveId: 'archive-1',
    archiveVersion: '2026.08.17.1',
    bundleAssetId: 'bundle-1',
    bundleSha256: 'a'.repeat(64),
    campaignId: 'campaign-1',
    contentRef: {
      branch: 'main',
      commitSha: 'e'.repeat(40),
      path: 'campaigns/campaign-1',
      provider: 'git',
      repository: 'YunYouJun/studio-content',
      treeSha: 'f'.repeat(40),
    },
    createdAt: '2026-08-17T00:00:00.000Z',
    deliverables: [{ assetHashes: {}, contentHash: 'd'.repeat(64), id: 'x', kind: 'platform', platform: 'x', status: 'pending_approval' }],
    inputHash: 'b'.repeat(64),
    manifestHash: 'c'.repeat(64),
    provider: 'drive',
    schemaVersion: 1,
    status: 'pending_approval',
    ...input,
  }
}

describe('campaign archive approval workflows', () => {
  it('keeps old content approval while a newer approval revokes execution authorization', () => {
    const previous = archive({
      archiveId: 'archive-old',
      archiveVersion: '2026.08.16.1',
      deliverables: [
        { assetHashes: {}, contentHash: 'd'.repeat(64), id: 'x', kind: 'platform', platform: 'x', status: 'approved' },
        { assetHashes: {}, contentHash: 'e'.repeat(64), id: 'qq-group', kind: 'handoff', publishedAt: '2026-08-16T02:00:00.000Z', status: 'published' },
      ],
      status: 'partially_published',
    })
    const current = archive()
    const result = approveCampaignArchive([previous, current], current.archiveId, 'user-1', new Date('2026-08-17T01:00:00.000Z'))

    expect(result[0]).toEqual(expect.objectContaining({
      deliverables: [
        expect.objectContaining({ id: 'x', status: 'superseded' }),
        expect.objectContaining({ id: 'qq-group', status: 'published' }),
      ],
      status: 'partially_published',
    }))
    expect(result[1]).toEqual(expect.objectContaining({
      approval: { approvedAt: '2026-08-17T01:00:00.000Z', approvedBy: 'user-1' },
      status: 'approved',
    }))
    expect(isArchiveDeliverableExecutionAuthorized(result, 'archive-old', 'x')).toBe(false)
    expect(isArchiveDeliverableExecutionAuthorized(result, 'archive-1', 'x')).toBe(true)
  })

  it('keeps historical Git-backed archives parseable and valid for publication authorization', () => {
    const legacyRecord = campaignArchiveRecordSchema.parse(archive({
      approval: { approvedAt: '2026-08-17T01:00:00.000Z', approvedBy: 'user-1' },
      deliverables: [{ assetHashes: {}, contentHash: 'd'.repeat(64), id: 'platform:x', kind: 'platform', platform: 'x', status: 'approved' }],
      status: 'approved',
    }))
    const campaign: Campaign = {
      assets: [],
      createdAt: '2026-08-17T00:00:00.000Z',
      id: 'campaign-1',
      nextAction: 'Publish',
      projectUrl: 'https://example.com/project',
      publications: [{
        pack: {
          assetIds: [],
          body: 'Archived body',
          contentHash: 'd'.repeat(64),
          preparedAt: '2026-08-17T00:00:00.000Z',
          sourceRevision: 1,
          summary: 'Summary',
          tags: [],
          title: 'Title',
        },
        platform: 'x',
        status: 'ready',
      }],
      revision: 2,
      stage: 'prepared',
      summary: 'Summary',
      targetPlatforms: ['x'],
      title: 'Campaign',
      updatedAt: '2026-08-17T00:00:00.000Z',
    }
    expect(legacyRecord.contentRef.provider).toBe('git')
    expect(assertCampaignPublicationAuthorizedByArchive(campaign, [legacyRecord], 'x').archiveId).toBe('archive-1')
  })

  it('requires a rejection reason', () => {
    expect(() => rejectCampaignArchive(archive(), ' ', 'user-1')).toThrow('reason is required')
    expect(rejectCampaignArchive(archive(), 'CTA URL is wrong', 'user-1').status).toBe('rejected')
  })

  it('permits manual cleanup only after a rejected or fully superseded archive is 30 days old', () => {
    const now = new Date('2026-09-17T00:00:00.000Z')
    expect(() => assertCampaignArchiveCleanupEligible(archive({
      rejection: { reason: 'obsolete', rejectedAt: '2026-08-17T00:00:00.000Z', rejectedBy: 'user-1' },
      status: 'rejected',
    }), now)).not.toThrow()
    expect(() => assertCampaignArchiveCleanupEligible(archive({
      status: 'superseded',
      supersededAt: '2026-09-01T00:00:00.000Z',
    }), now)).toThrow('older than 30 days')
    expect(() => assertCampaignArchiveCleanupEligible(archive({ status: 'approved' }), now)).toThrow('older than 30 days')
  })

  it('authorizes only the exact approved pack and asset hashes', () => {
    const currentCampaign: Campaign = {
      assets: [{ assetId: 'cover', kind: 'image', label: 'Cover', provider: 'drive', sha256: 'a'.repeat(64) }],
      createdAt: '2026-08-17T00:00:00.000Z',
      id: 'campaign-1',
      nextAction: 'Publish',
      projectUrl: 'https://example.com',
      publications: [{
        pack: {
          assetIds: ['cover'],
          body: 'Body',
          contentHash: 'd'.repeat(64),
          preparedAt: '2026-08-17T00:00:00.000Z',
          sourceRevision: 1,
          summary: 'Summary',
          tags: [],
          title: 'Title',
        },
        platform: 'x',
        status: 'ready',
      }],
      revision: 1,
      stage: 'prepared',
      summary: 'Summary',
      targetPlatforms: ['x'],
      title: 'Campaign',
      updatedAt: '2026-08-17T00:00:00.000Z',
    }
    const approved = archive({
      deliverables: [{
        assetHashes: { cover: 'a'.repeat(64) },
        contentHash: 'd'.repeat(64),
        id: 'platform:x',
        kind: 'platform',
        platform: 'x',
        status: 'approved',
      }],
      status: 'approved',
    })
    expect(assertCampaignPublicationAuthorizedByArchive(currentCampaign, [approved], 'x')).toBe(approved)

    const changed = structuredClone(currentCampaign)
    if (changed.publications[0]?.pack)
      changed.publications[0].pack.contentHash = 'e'.repeat(64)
    expect(() => assertCampaignPublicationAuthorizedByArchive(changed, [approved], 'x'))
      .toThrow('not covered by an approved archive')
  })

  it('does not authorize a matching old archive after a newer overlapping archive is approved', () => {
    const currentCampaign: Campaign = {
      assets: [],
      createdAt: '2026-08-17T00:00:00.000Z',
      id: 'campaign-1',
      nextAction: 'Publish',
      projectUrl: 'https://example.com',
      publications: [{
        pack: {
          assetIds: [],
          body: 'Old body',
          contentHash: 'd'.repeat(64),
          preparedAt: '2026-08-17T00:00:00.000Z',
          sourceRevision: 1,
          summary: 'Summary',
          tags: [],
          title: 'Title',
        },
        platform: 'x',
        status: 'ready',
      }],
      revision: 1,
      stage: 'prepared',
      summary: 'Summary',
      targetPlatforms: ['x'],
      title: 'Campaign',
      updatedAt: '2026-08-17T00:00:00.000Z',
    }
    const oldArchive = archive({
      archiveId: 'archive-old',
      archiveVersion: '2026.08.16.1',
      deliverables: [{
        assetHashes: {},
        contentHash: 'd'.repeat(64),
        id: 'platform:x',
        kind: 'platform',
        platform: 'x',
        status: 'approved',
      }],
      status: 'approved',
    })
    const newerArchive = archive({
      archiveId: 'archive-new',
      archiveVersion: '2026.08.17.1',
      deliverables: [{
        assetHashes: {},
        contentHash: 'e'.repeat(64),
        id: 'platform:x',
        kind: 'platform',
        platform: 'x',
        status: 'approved',
      }],
      status: 'approved',
    })

    expect(() => assertCampaignPublicationAuthorizedByArchive(currentCampaign, [oldArchive, newerArchive], 'x'))
      .toThrow('not covered by an approved archive')
  })

  it('writes publication evidence back to the exact archive deliverable', () => {
    const approved = archive({
      deliverables: [
        { assetHashes: {}, contentHash: 'd'.repeat(64), id: 'platform:x', kind: 'platform', platform: 'x', status: 'approved' },
        { assetHashes: {}, contentHash: 'e'.repeat(64), id: 'handoff:qq-group', kind: 'handoff', status: 'approved' },
      ],
      status: 'approved',
    })
    const first = recordArchiveDeliverablePublished(approved, 'platform:x', {
      publishedAt: '2026-08-17T02:00:00.000Z',
      url: 'https://x.com/yunyoujun/status/1',
    })
    expect(first.status).toBe('partially_published')
    const complete = recordArchiveDeliverablePublished(first, 'handoff:qq-group', {
      publishedAt: '2026-08-17T02:10:00.000Z',
      url: 'https://example.com/qq-group',
    })
    expect(complete.status).toBe('published')
  })

  it('rejects archive creation while a publication dispatch is in progress', () => {
    const dispatchingCampaign: Campaign = {
      assets: [],
      createdAt: '2026-08-17T00:00:00.000Z',
      id: 'campaign-1',
      nextAction: 'Wait',
      projectUrl: 'https://example.com',
      publications: [{
        dispatch: {
          adapter: 'x',
          assetHashes: {},
          attemptId: 'attempt-1',
          packHash: 'a'.repeat(64),
          sourceRevision: 1,
          startedAt: '2026-08-17T01:00:00.000Z',
          startedBy: 'owner-1',
          state: 'in_progress',
        },
        platform: 'x',
        status: 'publishing',
      }],
      revision: 1,
      stage: 'prepared',
      summary: 'Summary',
      targetPlatforms: ['x'],
      title: 'Campaign',
      updatedAt: '2026-08-17T00:00:00.000Z',
    }
    expect(() => assertNoActivePublicationDispatch(dispatchingCampaign)).toThrow('active publication dispatch')
    dispatchingCampaign.publications[0]!.dispatch!.state = 'succeeded'
    expect(() => assertNoActivePublicationDispatch(dispatchingCampaign)).not.toThrow()
  })

  it('resolves supersession only from an older overlapping unexecuted deliverable', () => {
    const old = archive({
      archiveId: 'archive-old',
      archiveVersion: '2026.08.16.1',
      deliverables: [{ assetHashes: {}, contentHash: 'd'.repeat(64), id: 'platform:x', kind: 'platform', platform: 'x', status: 'approved' }],
      status: 'approved',
    })
    const published = archive({
      archiveId: 'archive-published',
      archiveVersion: '2026.08.16.2',
      deliverables: [{ assetHashes: {}, contentHash: 'd'.repeat(64), id: 'platform:x', kind: 'platform', platform: 'x', status: 'published' }],
      status: 'published',
    })
    expect(resolveRequiredSupersedesArchiveId([old, published], '2026.08.17.1', ['platform:x'])).toBe('archive-old')
    expect(resolveRequiredSupersedesArchiveId([old], '2026.08.15.1', ['platform:x'])).toBeUndefined()
  })
})

describe('campaign archive execution leases', () => {
  it('issues a 30-minute lease and revokes a prior active lease for the deliverable', () => {
    const now = new Date('2026-08-17T01:00:00.000Z')
    const approved = archive({
      deliverables: [{ assetHashes: {}, contentHash: 'd'.repeat(64), id: 'x', kind: 'platform', platform: 'x', status: 'approved' }],
      status: 'approved',
    })
    const prior = {
      archiveId: 'archive-old',
      campaignId: 'campaign-1',
      createdAt: '2026-08-17T00:50:00.000Z',
      createdBy: 'user-1',
      deliverableId: 'x',
      expiresAt: '2026-08-17T01:20:00.000Z',
      leaseId: 'lease-old',
      status: 'active' as const,
    }
    const result = issueArchiveExecutionLease(approved, 'x', 'user-1', [prior], now)

    expect(result.leases[0]?.status).toBe('revoked')
    expect(result.lease.expiresAt).toBe('2026-08-17T01:30:00.000Z')
    expect(consumeArchiveExecutionLease(result.lease, new Date('2026-08-17T01:10:00.000Z')).status).toBe('consumed')
  })

  it('refuses leases for unapproved deliverables and expires stale leases', () => {
    expect(() => issueArchiveExecutionLease(archive(), 'x', 'user-1', [])).toThrow('approved, unexecuted')

    const approved = archive({
      deliverables: [{ assetHashes: {}, contentHash: 'd'.repeat(64), id: 'x', kind: 'platform', platform: 'x', status: 'approved' }],
      status: 'approved',
    })
    const { lease } = issueArchiveExecutionLease(approved, 'x', 'user-1', [], new Date('2026-08-17T01:00:00.000Z'))
    expect(consumeArchiveExecutionLease(lease, new Date('2026-08-17T01:30:00.000Z')).status).toBe('expired')
  })
})
