import type { PlatformId } from '@yunyoujun/studio-core'
import { randomUUID } from 'node:crypto'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { consumeAuthorizedArchiveExecutionLease } from '../../../../../utils/campaign-archive-lease-service'
import { assertCampaignPublicationAuthorizedByArchive } from '../../../../../utils/campaign-archive-workflows'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { platformSchema, publicationBrowserHandoffRequestSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'
import { beginCampaignPublicationDispatch } from '../../../../../utils/studio-workflows'
import { createXBrowserHandoff } from '../../../../../utils/x-browser-handoff'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const platformResult = platformSchema.safeParse(getRouterParam(event, 'platform'))
  if (!campaignId || !platformResult.success)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and platform are required' })
  const platform: PlatformId = platformResult.data
  if (platform !== 'x')
    throw createError({ statusCode: 400, statusMessage: `${PLATFORM_LABELS[platform]} has no browser publication handoff` })
  const input = await readStudioBody(event, publicationBrowserHandoffRequestSchema)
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

  const attemptId = `browser-${randomUUID()}`
  const update = beginCampaignPublicationDispatch(current, input.expectedRevision, platform, user.uid, { attemptId })
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const publication = campaign.publications.find(candidate => candidate.platform === platform)
  if (!publication)
    throw createError({ statusCode: 500, statusMessage: 'X publication disappeared after browser handoff started' })

  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    artifacts: publication.pack?.assetIds.map(assetId => ({ kind: 'media' as const, platform, ref: `drive://items/${assetId}` })) ?? [],
    campaignId,
    invocationId: attemptId,
    kind: 'publication_dispatch',
    outputs: [
      { label: 'Browser handoff attempt', value: attemptId },
      ...(publication.approval ? [{ label: 'Approval ID', value: publication.approval.approvalId }] : []),
    ],
    requiresApproval: true,
    retryGuidance: '先核对 X 原帖及账号时间线；成功后写回回复 URL，未确认失败前不得盲目重试。',
    status: 'requires_action',
    summary: '已记录 X 最终批准并启动浏览器接力；回复 URL 写回前队列停在 X',
  }))

  return createXBrowserHandoff({ campaign, publication, attemptId, receiptId: receipt.id })
})
