import { createError, defineEventHandler, getRouterParam, readValidatedBody } from 'h3'
import { requireLocalCodexAccess } from '../../../../utils/local-codex-access'
import { getLocalCodexManager } from '../../../../utils/local-codex-manager'
import { localCodexResponseSchema } from '../../../../utils/local-codex-schemas'

export default defineEventHandler(async (event) => {
  const user = await requireLocalCodexAccess(event, { mutation: true })
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const input = await readValidatedBody(event, localCodexResponseSchema.parse)
  return getLocalCodexManager(event).respond(user.uid, campaignId, input)
})
