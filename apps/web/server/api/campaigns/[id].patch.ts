import { invalidatePublicationApprovals } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import { createStudioReceipt } from '../../utils/studio-factories'
import { getStudioRepository } from '../../utils/studio-repository'
import { updateCampaignSchema } from '../../utils/studio-schemas'
import { readStudioBody } from '../../utils/studio-validation'
import { assertCampaignHasNoActiveDispatch } from '../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, updateCampaignSchema)
  const { expectedRevision, ...update } = input
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  assertCampaignHasNoActiveDispatch(current)
  const campaign = await repository.updateCampaign(user.uid, campaignId, expectedRevision, {
    ...update,
    publications: invalidatePublicationApprovals(current.publications),
  })
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'campaign_updated',
    summary: `项目推进到「${campaign.stage}」：${campaign.nextAction}`,
  }))

  return { campaign, receipt }
})
