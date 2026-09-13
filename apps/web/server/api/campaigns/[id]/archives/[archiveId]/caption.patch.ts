import { createError, defineEventHandler, getRouterParam } from 'h3'
import { z } from 'zod'
import { prepareArchivedCaption } from '../../../../../utils/publication-caption'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { platformSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'

const inputSchema = z.object({ platform: platformSchema, expectedContentHash: z.string().regex(/^[a-f\d]{64}$/), body: z.string().trim().min(1).max(120000) })

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const { repository } = getStudioRepository(event)
  const campaignId = getRouterParam(event, 'id') ?? ''
  const input = await readStudioBody(event, inputSchema)
  const [campaign, archive] = await Promise.all([
    repository.getCampaign(user.uid, campaignId),
    repository.getCampaignArchive(user.uid, getRouterParam(event, 'archiveId') ?? ''),
  ])
  if (!campaign || !archive || archive.campaignId !== campaignId)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  const update = prepareArchivedCaption(campaign, archive, input.platform, input.expectedContentHash, input.body)
  return { campaign: await repository.updateCampaign(user.uid, campaign.id, campaign.revision, update) }
})
