import { createError, defineEventHandler, getRouterParam } from 'h3'
import { approveCampaignArchive, rejectCampaignArchive } from '../../../../../utils/campaign-archive-workflows'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'
import { decideCampaignArchiveSchema } from '../../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const archiveId = getRouterParam(event, 'archiveId')
  if (!campaignId || !archiveId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and archive IDs are required' })
  const input = await readStudioBody(event, decideCampaignArchiveSchema)
  const { repository } = getStudioRepository(event)
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const current = archives.find(archive => archive.archiveId === archiveId)
  if (!current)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })

  const archive = input.decision === 'approve'
    ? approveCampaignArchive(archives, archiveId, user.uid).find(candidate => candidate.archiveId === archiveId)
    : rejectCampaignArchive(current, input.reason, user.uid)
  if (!archive)
    throw createError({ statusCode: 500, statusMessage: 'Campaign archive decision could not be resolved' })
  return { archive: await repository.updateCampaignArchive(user.uid, archiveId, current.status, archive) }
})
