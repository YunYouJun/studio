import type { PlatformId } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { platformSchema, preparePublicationPackSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'
import { prepareCampaignPublication } from '../../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const platformResult = platformSchema.safeParse(getRouterParam(event, 'platform'))
  if (!campaignId || !platformResult.success)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and platform are required' })

  const input = await readStudioBody(event, preparePublicationPackSchema)
  const { expectedRevision, ...packInput } = input
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const platform: PlatformId = platformResult.data
  const update = prepareCampaignPublication(current, expectedRevision, platform, packInput)
  const campaign = await repository.updateCampaign(user.uid, campaignId, expectedRevision, update)
  return { campaign }
})
