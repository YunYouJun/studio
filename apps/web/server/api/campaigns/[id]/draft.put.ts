import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { getStudioRepository } from '../../../utils/studio-repository'
import { saveCampaignDraftSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const input = await readStudioBody(event, saveCampaignDraftSchema)
  if (input.draft.campaignId !== campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign draft identity does not match the route' })
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  return {
    draft: await repository.saveCampaignDraft(user.uid, input.expectedDraftRevision, input.draft),
  }
})
