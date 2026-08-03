import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { createStudioReceipt } from '../../../utils/studio-factories'
import { getStudioRepository } from '../../../utils/studio-repository'
import { platformFeedbackSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, platformFeedbackSchema)
  const { repository } = getStudioRepository(event)
  if (!await repository.getCampaign(user.uid, campaignId))
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'platform_feedback',
    status: 'requires_action',
    summary: input.summary,
  }))

  return { receipt }
})
