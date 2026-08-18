import { createError, defineEventHandler, getRouterParam } from 'h3'
import { issueAuthorizedArchiveExecutionLease } from '../../../../../utils/campaign-archive-lease-service'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { issueArchiveExecutionLeaseSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const archiveId = getRouterParam(event, 'archiveId')
  if (!campaignId || !archiveId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and archive IDs are required' })
  const input = await readStudioBody(event, issueArchiveExecutionLeaseSchema)
  const { repository } = getStudioRepository(event)
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const archive = archives.find(candidate => candidate.archiveId === archiveId)
  if (!archive)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  return {
    lease: await issueAuthorizedArchiveExecutionLease({
      archive,
      archives,
      deliverableId: input.deliverableId,
      ownerUid: user.uid,
      repository,
    }),
  }
})
