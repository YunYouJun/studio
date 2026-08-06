import type { PlatformId } from '@yunyoujun/studio-core'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'
import { sendFeishuApprovalNotification } from '../../../../../utils/feishu-notifier'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { platformSchema, preparePublicationPackSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'
import { prepareCampaignPublication } from '../../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const platformResult = platformSchema.safeParse(getRouterParam(event, 'platform'))
  if (!campaignId || !platformResult.success)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and platform are required' })

  const input = await readStudioBody(event, preparePublicationPackSchema)
  const { expectedRevision, ...packInput } = input
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const platform: PlatformId = platformResult.data
  const update = prepareCampaignPublication(current, expectedRevision, platform, packInput)
  const campaign = await repository.updateCampaign(user.uid, campaignId, expectedRevision, update)
  const publication = campaign.publications.find(candidate => candidate.platform === platform)
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'publication_pack_prepared',
    outputs: publication?.pack
      ? [{ label: `${PLATFORM_LABELS[platform]} pack hash`, value: publication.pack.contentHash }]
      : [],
    requiresApproval: true,
    status: 'requires_action',
    summary: `${PLATFORM_LABELS[platform]} 发布包已准备，等待人工批准`,
  }))

  const config = useRuntimeConfig(event)
  const notification = publication?.pack
    ? await sendFeishuApprovalNotification(String(config.studioFeishuBotWebhookUrl || ''), {
        appOrigin: String(config.public.appOrigin),
        campaign,
        pack: publication.pack,
        platform,
      })
    : { detail: 'Publication pack is missing', status: 'failed' as const }
  if (notification.status !== 'disabled') {
    await repository.createReceipt(user.uid, createStudioReceipt({
      campaignId,
      kind: 'notification',
      status: notification.status === 'sent' ? 'succeeded' : 'failed',
      summary: notification.status === 'sent'
        ? `已发送 ${PLATFORM_LABELS[platform]} 飞书审批通知`
        : `飞书审批通知失败：${notification.detail}`,
    }))
  }

  return { campaign, notification, receipt }
})
