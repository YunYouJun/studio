import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { selectRecordingTakeSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'
import { setCampaignRecordingTakeSelection } from '../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const takeId = getRouterParam(event, 'takeId')
  if (!campaignId || !takeId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID and take ID are required' })

  const input = await readStudioBody(event, selectRecordingTakeSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = setCampaignRecordingTakeSelection(current, input.expectedRevision, takeId, input.selected)
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'campaign_updated',
    outputs: [{ label: input.selected ? '已选 Take' : '已取消 Take', value: takeId }],
    summary: input.selected ? `选择录制 Take：${takeId}` : `取消选择录制 Take：${takeId}`,
  }))

  return { campaign, receipt }
})
