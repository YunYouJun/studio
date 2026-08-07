import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { importCampaignCoversSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'
import { importCampaignCovers } from '../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, importCampaignCoversSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = importCampaignCovers(
    current,
    input.expectedRevision,
    input.receipt,
  )
  const campaign = await repository.updateCampaign(
    user.uid,
    campaignId,
    input.expectedRevision,
    update,
  )
  const platformNames = input.receipt.outputs
    .map(output => PLATFORM_LABELS[output.platform])
    .join('、')
  const projectUrl = /^https?:\/\//i.test(input.receipt.projectRef)
    ? input.receipt.projectRef
    : undefined
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    artifacts: [
      { kind: 'manifest', ref: input.receipt.manifestRef },
      ...input.receipt.outputs.flatMap(output => [
        { kind: 'media' as const, platform: output.platform, ref: output.asset.assetId },
        { kind: 'audit' as const, platform: output.platform, ref: output.auditRef },
      ]),
    ],
    campaignId,
    coverGeneration: input.receipt,
    invocationId: `generate-platform-covers:${campaignId}:r${input.receipt.sourceRevision}`,
    kind: 'skill_run',
    outputs: [
      {
        label: '封面项目',
        ...(projectUrl ? { url: projectUrl } : {}),
        value: input.receipt.projectRef,
      },
      ...input.receipt.outputs.map(output => ({
        label: `${PLATFORM_LABELS[output.platform]}封面`,
        value: output.asset.assetId,
      })),
    ],
    requiresApproval: true,
    retryable: false,
    skillId: 'generate-platform-covers',
    status: 'requires_action',
    summary: `${platformNames}封面已生成并绑定，等待人工核对`,
    warnings: input.receipt.warnings.map(warning => warning.message),
  }))

  return { campaign, receipt }
})
