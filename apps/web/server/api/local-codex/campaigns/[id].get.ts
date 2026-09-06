import { createError, defineEventHandler, getRouterParam } from 'h3'
import { requireLocalCodexAccess } from '../../../utils/local-codex-access'
import { getLocalCodexManager } from '../../../utils/local-codex-manager'
import { getStudioRepository } from '../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireLocalCodexAccess(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  return getLocalCodexManager(event).getSnapshot(user.uid, campaignId)
})
