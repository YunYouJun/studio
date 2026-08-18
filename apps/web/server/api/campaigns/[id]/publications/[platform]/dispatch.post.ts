import type { PlatformId } from '@yunyoujun/studio-core'
import { randomUUID } from 'node:crypto'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { consumeAuthorizedArchiveExecutionLease } from '../../../../../utils/campaign-archive-lease-service'
import { assertCampaignPublicationAuthorizedByArchive, recordArchiveDeliverablePublished } from '../../../../../utils/campaign-archive-workflows'
import { getPublicationAdapterSnapshot, getXPublicationAdapter } from '../../../../../utils/publication-adapters'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { platformSchema, publicationDispatchRequestSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'
import {
  beginCampaignPublicationDispatch,
  finishCampaignPublicationDispatch,
} from '../../../../../utils/studio-workflows'
import { XPublicationAdapterError } from '../../../../../utils/x-publication-adapter'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const platformResult = platformSchema.safeParse(getRouterParam(event, 'platform'))
  if (!campaignId || !platformResult.success)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and platform are required' })
  const platform: PlatformId = platformResult.data
  if (platform !== 'x')
    throw createError({ statusCode: 400, statusMessage: `${PLATFORM_LABELS[platform]} has no automatic publication adapter` })
  const input = await readStudioBody(event, publicationDispatchRequestSchema)
  const availability = getPublicationAdapterSnapshot(event).x
  if (!availability.configured)
    throw createError({ statusCode: 503, statusMessage: availability.detail })

  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const approvedArchive = assertCampaignPublicationAuthorizedByArchive(
    current,
    archives,
    platform,
  )
  await consumeAuthorizedArchiveExecutionLease({
    archive: approvedArchive,
    archives,
    campaignId,
    deliverableId: `platform:${platform}`,
    leaseId: input.leaseId,
    ownerUid: user.uid,
    repository,
  })

  const attemptId = `dispatch-${randomUUID()}`
  const dispatchUpdate = beginCampaignPublicationDispatch(
    current,
    input.expectedRevision,
    platform,
    user.uid,
    { attemptId },
  )
  const dispatching = await repository.updateCampaign(
    user.uid,
    campaignId,
    input.expectedRevision,
    dispatchUpdate,
  )
  const publication = dispatching.publications.find(candidate => candidate.platform === platform)
  if (!publication)
    throw createError({ statusCode: 500, statusMessage: 'X publication disappeared after dispatch started' })

  const published = await getXPublicationAdapter(event, user.uid).publish(dispatching, publication).catch(async (error) => {
    const adapterError = normalizeAdapterError(error)
    const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
      campaignId,
      invocationId: attemptId,
      kind: 'publication_dispatch',
      outputs: [
        { label: 'Adapter error', value: adapterError.code },
        ...(publication.approval ? [{ label: 'Approval ID', value: publication.approval.approvalId }] : []),
      ],
      requiresApproval: adapterError.outcome === 'unknown',
      retryGuidance: adapterError.outcome === 'unknown'
        ? '先人工核对 X 账号时间线；找到帖子后登记 URL，确认未发布前也不要自动重试。'
        : '修复凭据、素材或 API 问题，更新发布包后重新进行最终人工确认。',
      status: adapterError.outcome === 'unknown' ? 'requires_action' : 'failed',
      summary: adapterError.outcome === 'unknown'
        ? 'X 发布结果未知，队列已停在 X 并禁止自动重试'
        : `X 发布失败，队列已停在 X：${adapterError.message}`,
      warnings: [adapterError.message],
    }))
    const update = finishCampaignPublicationDispatch(
      dispatching,
      dispatching.revision,
      platform,
      attemptId,
      {
        errorCode: adapterError.code,
        errorMessage: adapterError.message,
        outcome: adapterError.outcome,
      },
    )
    const campaign = await repository.updateCampaign(user.uid, campaignId, dispatching.revision, update)
    return {
      campaignRevision: campaign.revision,
      detail: receipt.summary,
      outcome: adapterError.outcome,
      receiptId: receipt.id,
    }
  })
  if ('outcome' in published)
    return published

  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    artifacts: publication.pack?.assetIds.map(assetId => ({ kind: 'media' as const, platform, ref: `drive://items/${assetId}` })) ?? [],
    campaignId,
    invocationId: attemptId,
    kind: 'publication_dispatch',
    outputs: [
      { label: 'X post URL', url: published.url, value: published.url },
      { label: 'X post ID', value: published.contentId },
      ...(publication.approval ? [{ label: 'Approval ID', value: publication.approval.approvalId }] : []),
    ],
    summary: 'X 发布成功，帖子 URL 与 Adapter 回执已记录；Campaign 写回后下一波按队列解锁',
  }))
  const update = finishCampaignPublicationDispatch(
    dispatching,
    dispatching.revision,
    platform,
    attemptId,
    { outcome: 'published', ...published },
  )
  const campaign = await repository.updateCampaign(user.uid, campaignId, dispatching.revision, update)
  const archive = recordArchiveDeliverablePublished(approvedArchive, `platform:${platform}`, {
    publishedAt: published.publishedAt,
    url: published.url,
  })
  await repository.updateCampaignArchive(user.uid, archive.archiveId, approvedArchive.status, archive)
  return {
    archiveId: archive.archiveId,
    campaignRevision: campaign.revision,
    detail: receipt.summary,
    outcome: 'published' as const,
    receiptId: receipt.id,
    url: published.url,
  }
})

function normalizeAdapterError(error: unknown): XPublicationAdapterError {
  if (error instanceof XPublicationAdapterError)
    return error
  if (error && typeof error === 'object') {
    const statusMessage = Reflect.get(error, 'statusMessage')
    if (typeof statusMessage === 'string' && statusMessage)
      return new XPublicationAdapterError('DEPENDENCY_FAILED', statusMessage)
  }
  return new XPublicationAdapterError('ADAPTER_FAILED', 'X publication adapter failed before a post was created')
}
