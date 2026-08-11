import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { importVoiceoverGenerationSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'
import { importCampaignVoiceover } from '../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, importVoiceoverGenerationSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = importCampaignVoiceover(current, input.expectedRevision, input.receipt)
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    artifacts: [
      { kind: 'media', ref: input.receipt.audio.assetId },
      ...(input.receipt.consentRef ? [{ kind: 'audit' as const, ref: input.receipt.consentRef }] : []),
    ],
    campaignId,
    invocationId: `generate-voiceover:${campaignId}:r${input.receipt.sourceRevision}`,
    kind: 'skill_run',
    outputs: [
      { label: '旁白音频', value: input.receipt.audio.assetId },
      { label: '配音引擎', value: `${input.receipt.provider.id}/${input.receipt.provider.model}` },
      { label: '字幕时间轴', value: `${input.receipt.timing.granularity}:${input.receipt.timing.words.length}` },
    ],
    requiresApproval: true,
    retryable: false,
    skillId: 'generate-voiceover',
    status: 'requires_action',
    summary: '正式旁白已生成并绑定，等待人工试听与读音核对',
    voiceoverGeneration: input.receipt,
    warnings: input.receipt.warnings,
  }))

  return { campaign, receipt }
})
