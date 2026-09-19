import type { Campaign } from '@yunyoujun/studio-core'
import type { z } from 'zod'
import type { createReviewNoteSchema, recordMeasurementSchema } from './production-schemas'
import { randomUUID } from 'node:crypto'
import { getPublicationReviewTasks, isReviewNoteCurrent } from '@yunyoujun/studio-core'
import { createError } from 'h3'

/** Require the exact reviewed control revision before recording operational state. */
export function assertProductionRevision(campaign: Campaign, expectedRevision: number): void {
  if (campaign.revision !== expectedRevision)
    throw createError({ statusCode: 409, statusMessage: 'Campaign changed; reload before saving' })
}

/** Pin a new review note to a current, integrity-bound video and valid timecode. */
export function addCampaignReviewNote(campaign: Campaign, input: z.infer<typeof createReviewNoteSchema>, now = new Date()): Pick<Campaign, 'reviewNotes'> {
  assertProductionRevision(campaign, input.expectedRevision)
  const { expectedRevision: _revision, ...fields } = input
  const note = { ...fields, createdAt: now.toISOString(), id: randomUUID() }
  const preview = campaign.content?.videoPreviews.find(item => item.id === input.previewId)
  if (!isReviewNoteCurrent(campaign, note) || !preview || preview.status === 'draft' || input.timeMs >= preview.durationMs)
    throw createError({ statusCode: 409, statusMessage: 'Review must reference current preview bytes and a time within the video' })
  if ((campaign.reviewNotes?.length ?? 0) >= 300)
    throw createError({ statusCode: 409, statusMessage: 'Campaign review note limit reached' })
  return { reviewNotes: [...campaign.reviewNotes ?? [], note] }
}

/** Record measured values against an existing publication and its elapsed review window. */
export function recordCampaignMeasurement(campaign: Campaign, input: z.infer<typeof recordMeasurementSchema>, now = new Date()): Pick<Campaign, 'measurements'> {
  assertProductionRevision(campaign, input.expectedRevision)
  const task = getPublicationReviewTasks(campaign, now).find(item => item.platform === input.platform && item.window === input.window && item.publicationUrl === input.publicationUrl)
  if (!task || Date.parse(input.observedAt) < Date.parse(task.dueAt) || Date.parse(input.observedAt) > now.getTime())
    throw createError({ statusCode: 409, statusMessage: 'Metrics require a published URL and an observation after the review deadline, not in the future' })
  const { expectedRevision: _revision, ...fields } = input
  const measurements = (campaign.measurements ?? []).filter(item => !(item.platform === input.platform && item.window === input.window && item.publicationUrl === input.publicationUrl))
  if (measurements.length >= 100)
    throw createError({ statusCode: 409, statusMessage: 'Campaign measurement limit reached' })
  return { measurements: [...measurements, { ...fields, recordedAt: now.toISOString() }] }
}
