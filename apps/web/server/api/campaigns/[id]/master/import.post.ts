import { createError, defineEventHandler, getRequestWebStream, getRouterParam } from 'h3'
import { readBoundedStream } from '../../../../utils/bounded-stream'
import { importMasterReceipt } from '../../../../utils/master-receipt'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { masterReceiptSchema } from '../../../../utils/studio-schemas'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const raw = await readBoundedStream(getRequestWebStream(event), 1024 * 1024)
  let body: unknown
  try {
    body = JSON.parse(new TextDecoder().decode(raw))
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Master receipt must be JSON' })
  }
  const parsed = masterReceiptSchema.safeParse(body)
  if (!parsed.success)
    throw createError({ statusCode: 400, statusMessage: 'Invalid master receipt', data: parsed.error.flatten() })
  const input = parsed.data
  const id = getRouterParam(event, 'id')
  if (id !== input.campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Receipt belongs to another campaign' })
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, id)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  const update = importMasterReceipt(current, input)
  const campaign = await repository.updateCampaign(user.uid, id, input.content.expectedRevision, update)
  return { campaign }
})
