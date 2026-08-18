import { createError, defineEventHandler, getRouterParam } from 'h3'
import { requireStudioUser } from '../../../utils/studio-auth'
import { getStudioRepository } from '../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const revision = await getStudioRepository(event).repository.getCampaignWorkspace(user.uid, campaignId)
  if (!revision)
    throw createError({ statusCode: 404, statusMessage: 'Campaign workspace was not found' })
  return revision
})
