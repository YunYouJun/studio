import type { Campaign, CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import {
  approveCampaignArchive,
  assertCampaignPublicationAuthorizedByArchive,
  consumeArchiveExecutionLease,
  isArchiveDeliverableExecutionAuthorized,
  issueArchiveExecutionLease,
  rejectCampaignArchive,
} from './campaign-archive-workflows'

function archive(input: Partial<CampaignArchiveRecord> = {}): CampaignArchiveRecord {
  return {
    archiveId: 'archive-1',
    archiveVersion: '2026.08.17.1',
    bundleAssetId: 'bundle-1',
    bundleSha256: 'a'.repeat(64),
    campaignId: 'campaign-1',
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

    expect(result[0]).toEqual(previous)
    expect(result[1]).toEqual(expect.objectContaining({
      approval: { approvedAt: '2026-08-17T01:00:00.000Z', approvedBy: 'user-1' },
      status: 'approved',
    }))
    expect(isArchiveDeliverableExecutionAuthorized(result, 'archive-old', 'x')).toBe(false)
    expect(isArchiveDeliverableExecutionAuthorized(result, 'archive-1', 'x')).toBe(true)
  })

  it('requires a rejection reason', () => {
    expect(() => rejectCampaignArchive(archive(), ' ', 'user-1')).toThrow('reason is required')
    expect(rejectCampaignArchive(archive(), 'CTA URL is wrong', 'user-1').status).toBe('rejected')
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
