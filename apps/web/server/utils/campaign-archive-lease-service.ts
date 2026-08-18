import type { ArchiveExecutionLease, CampaignArchiveRecord } from '@yunyoujun/studio-core'
import type { StudioRepository } from './studio-repository'
import { createError } from 'h3'
import { consumeArchiveExecutionLease, isArchiveDeliverableExecutionAuthorized, issueArchiveExecutionLease } from './campaign-archive-workflows'

export async function issueAuthorizedArchiveExecutionLease(input: {
  archive: CampaignArchiveRecord
  archives: CampaignArchiveRecord[]
  deliverableId: string
  now?: Date
  ownerUid: string
  repository: StudioRepository
}): Promise<ArchiveExecutionLease> {
  const existing = await input.repository.listArchiveExecutionLeases(input.ownerUid, input.archive.campaignId)
  const result = issueArchiveExecutionLease(
    input.archive,
    input.deliverableId,
    input.ownerUid,
    existing,
    input.now,
    isArchiveDeliverableExecutionAuthorized(input.archives, input.archive.archiveId, input.deliverableId),
  )
  for (const previous of result.leases.filter(candidate => candidate.leaseId !== result.lease.leaseId)) {
    const current = existing.find(candidate => candidate.leaseId === previous.leaseId)
    if (current && current.status !== previous.status)
      await input.repository.updateArchiveExecutionLease(input.ownerUid, current.leaseId, current.status, previous)
  }
  return input.repository.createArchiveExecutionLease(input.ownerUid, result.lease)
}

export async function consumeAuthorizedArchiveExecutionLease(input: {
  archive: CampaignArchiveRecord
  archives: CampaignArchiveRecord[]
  campaignId: string
  deliverableId: string
  leaseId: string
  now?: Date
  ownerUid: string
  repository: StudioRepository
}): Promise<ArchiveExecutionLease> {
  const leases = await input.repository.listArchiveExecutionLeases(input.ownerUid, input.campaignId)
  const lease = leases.find(candidate => candidate.leaseId === input.leaseId)
  if (!lease
    || lease.archiveId !== input.archive.archiveId
    || lease.campaignId !== input.campaignId
    || lease.deliverableId !== input.deliverableId) {
    throw createError({ statusCode: 409, statusMessage: 'Execution lease does not cover this archive deliverable' })
  }
  if (!isArchiveDeliverableExecutionAuthorized(input.archives, input.archive.archiveId, input.deliverableId))
    throw createError({ statusCode: 409, statusMessage: 'A newer approved archive revoked this execution authorization' })

  const consumed = consumeArchiveExecutionLease(lease, input.now)
  await input.repository.updateArchiveExecutionLease(input.ownerUid, lease.leaseId, lease.status, consumed)
  if (consumed.status !== 'consumed')
    throw createError({ statusCode: 409, statusMessage: 'Archive execution lease expired; issue a new lease' })
  return consumed
}
