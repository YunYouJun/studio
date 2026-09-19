import { createError, defineEventHandler, getRouterParam } from 'h3'
import { applyProductionAdoption, prepareProductionAdoption } from '../../../../utils/production-adoption'
import { productionAdoptionSchema } from '../../../../utils/production-schemas'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { readStudioBody } from '../../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const input = await readStudioBody(event, productionAdoptionSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, getRouterParam(event, 'id')!)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  if (input.mode === 'preview')
    return { preview: prepareProductionAdoption(current, input) }
  const campaign = await repository.updateCampaign(user.uid, current.id, input.expectedRevision, applyProductionAdoption(current, input))
  return { campaign }
})
