import { createError, defineEventHandler } from 'h3'
import { z } from 'zod'
import { recordArchiveDeliverablePublished } from '../../../../../utils/campaign-archive-workflows'
import { isNativePublicationUrl } from '../../../../../utils/publication-automation'
import { readPublicationExecution } from '../../../../../utils/publication-execution'
import { createStudioReceipt } from '../../../../../utils/studio-factories'
import { readStudioBody } from '../../../../../utils/studio-validation'
import { finishCampaignPublicationDispatch } from '../../../../../utils/studio-workflows'

const identity = { archiveId: z.string().min(1), attemptId: z.string().min(1), expectedRevision: z.number().int().positive() }
const schema = z.discriminatedUnion('outcome', [
  z.object({ ...identity, outcome: z.literal('published'), contentId: z.string().min(1).max(160), url: z.url().max(2048), publishedAt: z.iso.datetime({ offset: true }) }),
  z.object({ ...identity, outcome: z.literal('unknown'), errorCode: z.string().min(1).max(80), errorMessage: z.string().min(1).max(600) }),
])

export default defineEventHandler(async (event) => {
  const { archive, campaign, platform, publication, repository, user } = await readPublicationExecution(event, true)
  const input = await readStudioBody(event, schema)
  if (input.archiveId !== archive.archiveId || input.attemptId !== publication.dispatch!.attemptId)
    throw createError({ statusCode: 409, statusMessage: 'Execution identity changed' })
  if (input.outcome === 'published') {
    if (!isNativePublicationUrl(platform, input.url) || Date.parse(input.publishedAt) > Date.now())
      throw createError({ statusCode: 400, statusMessage: 'A verified canonical platform publication URL is required' })
  }
  if (publication.status === 'published' && (input.outcome !== 'published' || publication.url !== input.url || publication.contentId !== input.contentId || publication.publishedAt !== input.publishedAt))
    throw createError({ statusCode: 409, statusMessage: 'Result differs from the recorded publication' })
  const updated = publication.status === 'published'
    ? campaign
    : await repository.updateCampaign(user.uid, campaign.id, input.expectedRevision, finishCampaignPublicationDispatch(campaign, input.expectedRevision, platform, input.attemptId, input))
  if (input.outcome === 'published' && archive.deliverables.find(item => item.platform === platform)?.status !== 'published') {
    const published = recordArchiveDeliverablePublished(archive, `platform:${platform}`, input)
    await repository.updateCampaignArchive(user.uid, archive.archiveId, archive.status, published)
  }
  await repository.createReceipt(user.uid, createStudioReceipt({
    campaignId: campaign.id,
    invocationId: input.attemptId,
    kind: 'publication_dispatch',
    status: input.outcome === 'published' ? 'succeeded' : 'requires_action',
    summary: input.outcome === 'published' ? `已核验 ${platform} 发布链接` : input.errorMessage,
    outputs: [{ label: 'Archive ID', value: archive.archiveId }, ...(input.outcome === 'published' ? [{ label: '发布链接', value: input.url, url: input.url }] : [])],
  }))
  return { campaign: updated, outcome: input.outcome }
})
