import type { PlatformId } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { issueAuthorizedArchiveExecutionLease } from '../../../../../utils/campaign-archive-lease-service'
import { assertCampaignPublicationAuthorizedByArchive } from '../../../../../utils/campaign-archive-workflows'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { platformSchema } from '../../../../../utils/studio-schemas'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const platformResult = platformSchema.safeParse(getRouterParam(event, 'platform'))
  if (!campaignId || !platformResult.success)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and platform are required' })
  const platform: PlatformId = platformResult.data
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const archive = assertCampaignPublicationAuthorizedByArchive(campaign, archives, platform)
  const lease = await issueAuthorizedArchiveExecutionLease({
    archive,
    archives,
    deliverableId: `platform:${platform}`,
    ownerUid: user.uid,
    repository,
  })
  return { archiveId: archive.archiveId, lease }
})
