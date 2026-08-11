import { defineEventHandler } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../utils/studio-auth'
import { createContentSeries, createStudioReceipt } from '../utils/studio-factories'
import { getStudioRepository } from '../utils/studio-repository'
import { createContentSeriesSchema } from '../utils/studio-schemas'
import { readStudioBody } from '../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const input = await readStudioBody(event, createContentSeriesSchema)
  const { repository } = getStudioRepository(event)
  const series = await repository.createSeries(user.uid, createContentSeries(input))
  const receipt = await repository.createReceipt(user.uid, createStudioReceipt({
    kind: 'series_created',
    seriesId: series.id,
    summary: `创建内容专栏：${series.title}`,
  }))

  return { receipt, series }
})
