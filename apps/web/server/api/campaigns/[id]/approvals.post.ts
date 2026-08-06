import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { createStudioReceipt } from '../../../utils/studio-factories'
import { getStudioRepository } from '../../../utils/studio-repository'
import { approvePublicationsSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'
import { approveCampaignPublications } from '../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, approvePublicationsSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = approveCampaignPublications(current, input.expectedRevision, input.platforms, user.uid)
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const labels = input.platforms.map(platform => PLATFORM_LABELS[platform]).join('、')
  const approvalId = campaign.publications.find(publication => input.platforms.includes(publication.platform))?.approval?.approvalId
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'publication_approved',
    outputs: approvalId ? [{ label: 'Approval ID', value: approvalId }] : [],
    summary: `人工批准发布：${labels}`,
  }))

  return { campaign, receipt }
})
