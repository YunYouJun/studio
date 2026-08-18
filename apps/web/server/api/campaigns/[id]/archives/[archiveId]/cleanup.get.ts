import type { CampaignArchiveTombstone } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getQuery, getRouterParam } from 'h3'
import { assertCampaignArchiveCleanupEligible } from '../../../../../utils/campaign-archive-workflows'
import { getStudioDriveConsumer } from '../../../../../utils/drive-consumer'
import { requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const archiveId = getRouterParam(event, 'archiveId')
  const artifactId = getQuery(event).artifactId
  if (!campaignId || !archiveId || typeof artifactId !== 'string' || !/^gart_[a-f0-9]{64}$/u.test(artifactId))
    throw createError({ statusCode: 400, statusMessage: 'Campaign, archive and cleanup artifact IDs are required' })
  const { repository } = getStudioRepository(event)
  const archive = await repository.getCampaignArchive(user.uid, archiveId)
  if (!archive || archive.campaignId !== campaignId)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  assertCampaignArchiveCleanupEligible(archive)
  const { artifact } = await getStudioDriveConsumer(event, user.uid).getGeneratedArtifact(artifactId)
  if (artifact.status !== 'cleaned')
    return { artifact }
  const tombstone: CampaignArchiveTombstone = {
    archiveId,
    archiveVersion: archive.archiveVersion,
    campaignId,
    deletedAt: new Date().toISOString(),
    manifestHash: archive.manifestHash,
    terminalStatus: archive.status,
  }
  return {
    artifact,
    tombstone: await repository.finalizeCampaignArchiveCleanup(user.uid, archiveId, archive.status, tombstone),
  }
})
