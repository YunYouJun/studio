import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { createStudioReceipt } from '../../../utils/studio-factories'
import { getStudioRepository } from '../../../utils/studio-repository'
import { skillReceiptSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, skillReceiptSchema)
  const { repository } = getStudioRepository(event)
  if (!await repository.getCampaign(user.uid, campaignId))
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  if (input.campaignId !== campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Receipt belongs to another campaign' })
  const { campaignId: _receiptCampaignId, ...receiptInput } = input

  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'skill_run',
    ...receiptInput,
  }))

  return { receipt }
})
