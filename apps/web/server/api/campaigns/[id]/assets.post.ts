import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { createStudioReceipt } from '../../../utils/studio-factories'
import { getStudioRepository } from '../../../utils/studio-repository'
import { attachAssetSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'
import { attachCampaignAsset } from '../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, attachAssetSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = attachCampaignAsset(current, input.expectedRevision, input.asset)
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId,
    kind: 'asset_attached',
    outputs: [{ label: input.asset.label, value: input.asset.assetId }],
    summary: `关联 Drive 素材：${input.asset.label}`,
  }))

  return { campaign, receipt }
})
