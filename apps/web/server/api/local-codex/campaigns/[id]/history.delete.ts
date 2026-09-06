import { createError, defineEventHandler, getRouterParam } from 'h3'
import { requireLocalCodexAccess } from '../../../../utils/local-codex-access'
import { getLocalCodexManager } from '../../../../utils/local-codex-manager'

export default defineEventHandler(async (event) => {
  const user = await requireLocalCodexAccess(event, { mutation: true })
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  return getLocalCodexManager(event).clearHistory(user.uid, campaignId)
})
