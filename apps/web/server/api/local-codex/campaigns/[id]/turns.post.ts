import { createError, defineEventHandler, getRouterParam, readValidatedBody } from 'h3'
import { requireLocalCodexAccess } from '../../../../utils/local-codex-access'
import { getLocalCodexManager } from '../../../../utils/local-codex-manager'
import { localCodexTurnSchema } from '../../../../utils/local-codex-schemas'
import { getStudioRepository } from '../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireLocalCodexAccess(event, { mutation: true })
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readValidatedBody(event, localCodexTurnSchema.parse)
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  if (campaign.stage === 'archived')
    throw createError({ statusCode: 409, statusMessage: 'Archived Campaigns cannot start local Codex tasks' })

  return getLocalCodexManager(event).startTurn({
    campaign,
    instruction: input.instruction,
    ownerUid: user.uid,
  })
})
