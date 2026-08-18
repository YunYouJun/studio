import { createError, defineEventHandler, getRouterParam } from 'h3'
import { requireStudioUser } from '../../../utils/studio-auth'
import { getStudioRepository } from '../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  const draft = await repository.getCampaignDraft(user.uid, campaignId)
  if (!draft)
    throw createError({ statusCode: 503, statusMessage: 'Campaign draft is unavailable after the v2 cutover' })
  return { draft }
})
