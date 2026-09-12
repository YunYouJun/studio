import { createError, defineEventHandler, getRouterParam } from 'h3'
import { readArchiveReferences } from '../../../../../utils/campaign-archive-references'
import { getStudioDriveConsumer } from '../../../../../utils/drive-consumer'
import { requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const archiveId = getRouterParam(event, 'archiveId') ?? ''
  const archive = await getStudioRepository(event).repository.getCampaignArchive(user.uid, archiveId)
  if (!archive || archive.campaignId !== getRouterParam(event, 'id'))
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  return readArchiveReferences(getStudioDriveConsumer(event, user.uid), archive)
})
