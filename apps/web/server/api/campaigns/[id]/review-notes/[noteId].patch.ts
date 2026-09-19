import { createError, defineEventHandler, getRouterParam } from 'h3'
import { resolveReviewNoteSchema } from '../../../../utils/production-schemas'
import { assertProductionRevision } from '../../../../utils/production-workflows'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { readStudioBody } from '../../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const input = await readStudioBody(event, resolveReviewNoteSchema)
  const { repository } = getStudioRepository(event)
  const current = await repository.getCampaign(user.uid, getRouterParam(event, 'id')!)
  const noteId = getRouterParam(event, 'noteId')
  if (!current || !current.reviewNotes?.some(item => item.id === noteId))
    throw createError({ statusCode: 404, statusMessage: 'Review note was not found' })
  assertProductionRevision(current, input.expectedRevision)
  const reviewNotes = current.reviewNotes.map((item) => {
    if (item.id !== noteId)
      return item
    const { resolvedAt: _resolvedAt, ...note } = item
    return input.resolved ? { ...note, resolvedAt: new Date().toISOString() } : note
  })
  return { campaign: await repository.updateCampaign(user.uid, current.id, input.expectedRevision, { reviewNotes }) }
})
