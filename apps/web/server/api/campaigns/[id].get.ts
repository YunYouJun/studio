import { createError, defineEventHandler, getRouterParam } from 'h3'
import { requireStudioUser } from '../../utils/studio-auth'
import { getStudioRepository } from '../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const id = getRouterParam(event, 'id')
  const campaign = id ? await getStudioRepository(event).repository.getCampaign(user.uid, id) : undefined
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  return campaign
})
