import { createError, defineEventHandler, getRouterParam } from 'h3'
import { z } from 'zod'
import { reconcileBilibiliPublication } from '../../../../../utils/publication-reconciliation'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { createStudioReceipt } from '../../../../../utils/studio-factories'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { publicationReceiptSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'

const schema = publicationReceiptSchema.extend({ confirmation: z.literal('record-existing-bilibili-publication') })

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  if (getRouterParam(event, 'platform') !== 'bilibili')
    throw createError({ statusCode: 404, statusMessage: 'Publication reconciliation is only available for Bilibili' })
  const campaignId = getRouterParam(event, 'id')
  const input = await readStudioBody(event, schema)
  const { repository } = getStudioRepository(event)
  const current = campaignId ? await repository.getCampaign(user.uid, campaignId) : undefined
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  const publications = reconcileBilibiliPublication(current, { ...input, recordedBy: user.uid })
  if (publications === current.publications)
    return { campaign: current, reused: true }
  const campaign = await repository.updateCampaign(user.uid, current.id, input.expectedRevision, {
    publications,
    nextAction: 'B 站已发布：补齐相同版本的归档，无需再次投稿',
  })
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId: current.id,
    kind: 'publication_recorded',
    outputs: [{ label: '已核实的 B 站视频', value: input.url, url: input.url }],
    summary: '登记已发布视频，等待补齐归档；未创建新的发布授权',
  }))
  return { campaign, receipt, reused: false }
})
