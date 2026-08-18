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

  const decidedArchives = input.decision === 'approve'
    ? approveCampaignArchive(archives, archiveId, user.uid)
    : archives.map(candidate => candidate.archiveId === archiveId
        ? rejectCampaignArchive(current, input.reason, user.uid)
        : candidate)
  const archive = decidedArchives.find(candidate => candidate.archiveId === archiveId)
  if (!archive)
    throw createError({ statusCode: 500, statusMessage: 'Campaign archive decision could not be resolved' })
  const changed = decidedArchives.filter((candidate) => {
    const previous = archives.find(record => record.archiveId === candidate.archiveId)
    return previous && JSON.stringify(previous) !== JSON.stringify(candidate)
  })
  for (const candidate of changed.filter(candidate => candidate.archiveId !== archiveId)) {
    const previous = archives.find(record => record.archiveId === candidate.archiveId)
    if (previous)
      await repository.updateCampaignArchive(user.uid, candidate.archiveId, previous.status, candidate)
  }
  return { archive: await repository.updateCampaignArchive(user.uid, archiveId, current.status, archive) }
})
