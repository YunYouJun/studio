import type {
  ArchiveExecutionLease,
  Campaign,
  CampaignArchiveRecord,
  PlatformId,
} from '@yunyoujun/studio-core'
import { randomUUID } from 'node:crypto'
import { createError } from 'h3'

const ARCHIVE_CLEANUP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export function assertNoActivePublicationDispatch(campaign: Campaign): void {
  if (campaign.publications.some(publication => publication.dispatch?.state === 'in_progress')) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Campaign archive cannot be created during an active publication dispatch',
    })
  }
}

export function assertCampaignArchiveCleanupEligible(
  archive: CampaignArchiveRecord,
  now = new Date(),
): asserts archive is CampaignArchiveRecord & { status: 'rejected' | 'superseded' } {
  const terminalAt = archive.status === 'rejected'
    ? archive.rejection?.rejectedAt
    : archive.status === 'superseded'
      ? archive.supersededAt
      : undefined
  if (!terminalAt || now.getTime() - Date.parse(terminalAt) < ARCHIVE_CLEANUP_RETENTION_MS) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Only rejected or fully superseded archives older than 30 days can be cleaned up',
    })
  }
}

const EXECUTION_LEASE_DURATION_MS = 30 * 60 * 1000

export function resolveRequiredSupersedesArchiveId(
  records: CampaignArchiveRecord[],
  archiveVersion: string,
  deliverableIds: string[],
): string | undefined {
  const selected = new Set(deliverableIds)
  return records
    .filter(record => record.archiveVersion.localeCompare(archiveVersion, 'en', { numeric: true }) < 0)
    .filter(record => record.deliverables.some(deliverable => (
      selected.has(deliverable.id) && ['approved', 'pending_approval'].includes(deliverable.status)
    )))
    .sort((left, right) => right.archiveVersion.localeCompare(left.archiveVersion, 'en', { numeric: true }))[0]
    ?.archiveId
}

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
  )) && isArchiveDeliverableExecutionAuthorized(archives, candidate.archiveId, `platform:${platform}`))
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

  const approvedDeliverableIds = new Set(target.deliverables.map(deliverable => deliverable.id))

  return records.map((record) => {
    if (record.archiveId === archiveId) {
      return {
        ...record,
        approval: { approvedAt: now.toISOString(), approvedBy },
        deliverables: record.deliverables.map(deliverable => ({ ...deliverable, status: 'approved' as const })),
        status: 'approved' as const,
      }
    }
    if (record.archiveVersion.localeCompare(target.archiveVersion, 'en', { numeric: true }) >= 0)
      return record

    const deliverables = record.deliverables.map((deliverable) => {
      if (!approvedDeliverableIds.has(deliverable.id) || deliverable.status !== 'approved')
        return deliverable
      return { ...deliverable, status: 'superseded' as const }
    })
    if (deliverables.every(deliverable => ['rejected', 'skipped', 'superseded'].includes(deliverable.status)))
      return { ...record, deliverables, status: 'superseded' as const, supersededAt: now.toISOString() }
    if (deliverables.some(deliverable => deliverable.status === 'published'))
      return { ...record, deliverables, status: 'partially_published' as const }
    return { ...record, deliverables }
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
    campaignId: record.campaignId,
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
  return { ...lease, consumedAt: now.toISOString(), status: 'consumed' }
}

export function recordArchiveDeliverablePublished(
  record: CampaignArchiveRecord,
  deliverableId: string,
  input: { publishedAt: string, url: string },
): CampaignArchiveRecord {
  const deliverable = record.deliverables.find(candidate => candidate.id === deliverableId)
  if (!deliverable)
    throw createError({ statusCode: 404, statusMessage: 'Archive deliverable was not found' })
  if (!['approved', 'published'].includes(deliverable.status)) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Only an approved archive deliverable can be marked published',
    })
  }
  const deliverables = record.deliverables.map(candidate => candidate.id === deliverableId
    ? { ...candidate, ...input, status: 'published' as const }
    : candidate)
  const terminal = deliverables.every(candidate => ['published', 'skipped', 'superseded'].includes(candidate.status))
  const allExecuted = deliverables.every(candidate => ['published', 'skipped'].includes(candidate.status))
  return {
    ...record,
    deliverables,
    status: allExecuted
      ? 'published'
      : terminal || deliverables.some(candidate => candidate.status === 'published')
        ? 'partially_published'
        : record.status,
  }
}
