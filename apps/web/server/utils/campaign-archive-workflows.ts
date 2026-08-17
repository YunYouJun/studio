import type {
  ArchiveExecutionLease,
  Campaign,
  CampaignArchiveRecord,
  PlatformId,
} from '@yunyoujun/studio-core'
import { randomUUID } from 'node:crypto'
import { createError } from 'h3'

const EXECUTION_LEASE_DURATION_MS = 30 * 60 * 1000

export function assertCampaignPublicationAuthorizedByArchive(
  campaign: Campaign,
  archives: CampaignArchiveRecord[],
  platform: PlatformId,
): CampaignArchiveRecord {
  const publication = campaign.publications.find(candidate => candidate.platform === platform)
  if (!publication?.pack)
    throw createError({ statusCode: 409, statusMessage: 'Publication pack must be prepared before archive authorization' })
  const candidates = archives
    .filter(archive => ['approved', 'partially_published'].includes(archive.status))
    .sort((left, right) => right.archiveVersion.localeCompare(left.archiveVersion, 'en', { numeric: true }))
  const archive = candidates.find(candidate => candidate.deliverables.some(deliverable => (
    deliverable.id === `platform:${platform}`
    && deliverable.status === 'approved'
    && deliverable.contentHash === publication.pack?.contentHash
  )))
  if (!archive) {
    throw createError({
      statusCode: 409,
      statusMessage: 'The current publication pack is not covered by an approved archive',
    })
  }
  const deliverable = archive.deliverables.find(candidate => candidate.id === `platform:${platform}`)
  const currentAssetHashes = Object.fromEntries([...publication.pack.assetIds].sort().map((assetId) => {
    const asset = campaign.assets.find(candidate => candidate.assetId === assetId)
    if (!asset?.sha256)
      throw createError({ statusCode: 409, statusMessage: `Publication asset has no immutable SHA-256: ${assetId}` })
    return [assetId, asset.sha256.toLowerCase()]
  }))
  if (JSON.stringify(currentAssetHashes) !== JSON.stringify(deliverable?.assetHashes)) {
    throw createError({
      statusCode: 409,
      statusMessage: 'The current publication assets differ from the approved archive',
    })
  }
  return archive
}

function assertPendingArchive(record: CampaignArchiveRecord): void {
  if (record.status !== 'pending_approval') {
    throw createError({
      statusCode: 409,
      statusMessage: 'Only a pending archive can receive an approval decision',
    })
  }
}

export function approveCampaignArchive(
  records: CampaignArchiveRecord[],
  archiveId: string,
  approvedBy: string,
  now = new Date(),
): CampaignArchiveRecord[] {
  const target = records.find(record => record.archiveId === archiveId)
  if (!target)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  assertPendingArchive(target)

  return records.map((record) => {
    if (record.archiveId === archiveId) {
      return {
        ...record,
        approval: { approvedAt: now.toISOString(), approvedBy },
        deliverables: record.deliverables.map(deliverable => ({ ...deliverable, status: 'approved' as const })),
        status: 'approved' as const,
      }
    }
    return record
  })
}

export function isArchiveDeliverableExecutionAuthorized(
  records: CampaignArchiveRecord[],
  archiveId: string,
  deliverableId: string,
): boolean {
  const target = records.find(record => record.archiveId === archiveId)
  const deliverable = target?.deliverables.find(candidate => candidate.id === deliverableId)
  if (!target || deliverable?.status !== 'approved')
    return false
  return !records.some(record => (
    record.archiveId !== archiveId
    && ['approved', 'partially_published', 'published'].includes(record.status)
    && record.archiveVersion.localeCompare(target.archiveVersion, 'en', { numeric: true }) > 0
    && record.deliverables.some(candidate => candidate.id === deliverableId && ['approved', 'published'].includes(candidate.status))
  ))
}

export function rejectCampaignArchive(
  record: CampaignArchiveRecord,
  reason: string,
  rejectedBy: string,
  now = new Date(),
): CampaignArchiveRecord {
  assertPendingArchive(record)
  if (!reason.trim())
    throw createError({ statusCode: 400, statusMessage: 'Archive rejection reason is required' })
  return {
    ...record,
    deliverables: record.deliverables.map(deliverable => ({ ...deliverable, status: 'rejected' })),
    rejection: {
      reason: reason.trim(),
      rejectedAt: now.toISOString(),
      rejectedBy,
    },
    status: 'rejected',
  }
}

export function issueArchiveExecutionLease(
  record: CampaignArchiveRecord,
  deliverableId: string,
  createdBy: string,
  existingLeases: ArchiveExecutionLease[],
  now = new Date(),
  authorized = true,
): { lease: ArchiveExecutionLease, leases: ArchiveExecutionLease[] } {
  const deliverable = record.deliverables.find(candidate => candidate.id === deliverableId)
  if (!deliverable)
    throw createError({ statusCode: 404, statusMessage: 'Archive deliverable was not found' })
  if (deliverable.status !== 'approved') {
    throw createError({
      statusCode: 409,
      statusMessage: 'Only an approved, unexecuted deliverable can receive an execution lease',
    })
  }
  if (!authorized)
    throw createError({ statusCode: 409, statusMessage: 'A newer approved archive revoked this execution authorization' })

  const createdAt = now.toISOString()
  const lease: ArchiveExecutionLease = {
    archiveId: record.archiveId,
    createdAt,
    createdBy,
    deliverableId,
    expiresAt: new Date(now.getTime() + EXECUTION_LEASE_DURATION_MS).toISOString(),
    leaseId: randomUUID(),
    status: 'active',
  }
  const leases = existingLeases.map((existing) => {
    if (existing.deliverableId !== deliverableId || existing.status !== 'active')
      return existing
    const status = new Date(existing.expiresAt).getTime() <= now.getTime() ? 'expired' : 'revoked'
    return { ...existing, status } satisfies ArchiveExecutionLease
  })
  return { lease, leases: [...leases, lease] }
}

export function consumeArchiveExecutionLease(
  lease: ArchiveExecutionLease,
  now = new Date(),
): ArchiveExecutionLease {
  if (lease.status !== 'active')
    throw createError({ statusCode: 409, statusMessage: 'Archive execution lease is not active' })
  if (new Date(lease.expiresAt).getTime() <= now.getTime())
    return { ...lease, status: 'expired' }
  return { ...lease, status: 'consumed' }
}
