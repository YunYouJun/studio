import { createError, defineEventHandler, getRouterParam, readBody } from 'h3'
import { getStudioDriveConsumer } from '../../../../../../utils/drive-consumer'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const archiveId = getRouterParam(event, 'archiveId')
  const body = await readBody<unknown>(event)
  const artifactId = body && typeof body === 'object' ? Reflect.get(body, 'artifactId') : undefined
  if (!campaignId || !archiveId || typeof artifactId !== 'string' || !/^gart_[a-f0-9]{64}$/u.test(artifactId))
    throw createError({ statusCode: 400, statusMessage: 'Campaign, archive and generated artifact IDs are required' })
  const { repository } = getStudioRepository(event)
  const archive = await repository.getCampaignArchive(user.uid, archiveId)
  if (!archive || archive.campaignId !== campaignId)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  return getStudioDriveConsumer(event, user.uid).retryGeneratedArtifact(artifactId)
})
