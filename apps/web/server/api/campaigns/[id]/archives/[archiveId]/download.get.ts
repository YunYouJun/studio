import { createError, defineEventHandler, getQuery, getRouterParam } from 'h3'
import { getStudioDriveConsumer } from '../../../../../utils/drive-consumer'
import { requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const archiveId = getRouterParam(event, 'archiveId')
  const artifactId = String(getQuery(event).artifactId || '')
  if (!campaignId || !archiveId || !/^gart_[a-f0-9]{64}$/u.test(artifactId))
    throw createError({ statusCode: 400, statusMessage: 'Campaign, archive and generated artifact IDs are required' })
  const { repository } = getStudioRepository(event)
  const archive = await repository.getCampaignArchive(user.uid, archiveId)
  if (!archive || archive.campaignId !== campaignId)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  const drive = getStudioDriveConsumer(event, user.uid)
  const result = await drive.getGeneratedArtifact(artifactId)
  return result.artifact.status === 'ready'
    ? { ...result, download: await drive.getGeneratedArtifactDownload(artifactId) }
    : result
})
