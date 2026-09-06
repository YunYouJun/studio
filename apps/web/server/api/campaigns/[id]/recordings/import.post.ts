import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { importRecordingTakeSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'
import { importCampaignRecordingTake } from '../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })

  const input = await readStudioBody(event, importRecordingTakeSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, campaignId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })

  const update = importCampaignRecordingTake(current, input.expectedRevision, input.receipt)
  const campaign = await repository.updateCampaign(user.uid, campaignId, input.expectedRevision, update)
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    artifacts: [
      { kind: 'media', ref: input.receipt.original.assetId },
      ...(input.receipt.processed ? [{ kind: 'media' as const, ref: input.receipt.processed.assetId }] : []),
      ...(input.receipt.transcriptRef ? [{ kind: 'manifest' as const, ref: input.receipt.transcriptRef }] : []),
    ],
    campaignId,
    invocationId: `process-recording:${input.receipt.takeId}:r${input.receipt.sourceRevision}`,
    kind: 'skill_run',
    outputs: [
      { label: '录制 Take', value: input.receipt.takeId },
      { label: '素材角色', value: input.receipt.role },
      { label: '技术状态', value: input.receipt.status },
    ],
    recordingTake: input.receipt,
    requiresApproval: true,
    retryable: false,
    skillId: 'process-recording-take',
    status: 'requires_action',
    summary: input.receipt.status === 'captured' ? '原始录制 Take 已归档，等待技术检查与处理' : '录制 Take 已归档并完成技术处理，等待人工试听或预览',
    warnings: input.receipt.warnings,
  }))

  return { campaign, receipt }
})
