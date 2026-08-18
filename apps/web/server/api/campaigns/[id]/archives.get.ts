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
  const [archives, tombstones] = await Promise.all([
    repository.listCampaignArchives(user.uid, campaignId),
    repository.listCampaignArchiveTombstones(user.uid, campaignId),
  ])
  return { archives, tombstones }
})
