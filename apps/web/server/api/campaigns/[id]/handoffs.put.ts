import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { getStudioRepository } from '../../../utils/studio-repository'
import { updateCampaignHandoffsSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const input = await readStudioBody(event, updateCampaignHandoffsSchema)
  const campaign = await getStudioRepository(event).repository.updateCampaignHandoffs(
    user.uid,
    campaignId,
    input.expectedRevision,
    input.handoffs,
  )
  const revision = await getStudioRepository(event).repository.getCampaignWorkspace(user.uid, campaignId)
  if (!revision)
    throw createError({ statusCode: 500, statusMessage: 'Campaign workspace was not found after update' })
  return { campaign, contentRef: revision.contentRef, handoffs: revision.workspace.handoffs }
})
