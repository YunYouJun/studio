import { createError, defineEventHandler, getRouterParam, setResponseHeader } from 'h3'
import { readArchiveBundle } from '../../../../../utils/campaign-archive-references'
import { createArchiveReview } from '../../../../../utils/campaign-archive-review'
import { getStudioDriveConsumer } from '../../../../../utils/drive-consumer'
import { requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const archive = await getStudioRepository(event).repository.getCampaignArchive(user.uid, getRouterParam(event, 'archiveId') ?? '')
  if (!archive || archive.campaignId !== getRouterParam(event, 'id'))
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const bundle = await readArchiveBundle(getStudioDriveConsumer(event, user.uid), archive)
  return createArchiveReview(bundle.manifest, bundle.files)
})
