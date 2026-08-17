import { invalidatePublicationApprovals } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { createCampaignContentSource } from '../../../utils/studio-factories'
import { getStudioRepository } from '../../../utils/studio-repository'
import { updateCampaignContentSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'
import { assertCampaignHasNoActiveDispatch } from '../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, updateCampaignContentSchema)
  const { expectedRevision, expectedSourceRevision, ...sourceInput } = input
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  assertCampaignHasNoActiveDispatch(current)
  if (current.revision !== expectedRevision)
    throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })

  const currentSourceRevision = current.content?.sourceRevision ?? 0
  if (currentSourceRevision !== expectedSourceRevision) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Campaign content source changed in another session',
    })
  }

  const content = createCampaignContentSource(sourceInput, currentSourceRevision + 1)
  const campaign = await repository.updateCampaign(user.uid, campaignId, expectedRevision, {
    content,
    nextAction: `审阅 SOURCE REV ${content.sourceRevision} 的脚本、分镜、视频预览与平台包`,
    publications: invalidatePublicationApprovals(current.publications),
  })
  return { campaign }
})
