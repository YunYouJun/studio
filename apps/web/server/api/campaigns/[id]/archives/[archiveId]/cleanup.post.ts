import { createError, defineEventHandler, getRouterParam } from 'h3'
import { assertCampaignArchiveCleanupEligible } from '../../../../../utils/campaign-archive-workflows'
import { getStudioDriveConsumer } from '../../../../../utils/drive-consumer'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  const archiveId = getRouterParam(event, 'archiveId')
  if (!campaignId || !archiveId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign and archive IDs are required' })
  const { repository } = getStudioRepository(event)
  const archive = await repository.getCampaignArchive(user.uid, archiveId)
  if (!archive || archive.campaignId !== campaignId)
    throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
  assertCampaignArchiveCleanupEligible(archive)
  return getStudioDriveConsumer(event, user.uid).cleanupGeneratedArtifact({
    manifestHash: archive.manifestHash,
    requestedFilename: `campaign-${safeCampaignSegment(campaignId)}-${archive.archiveVersion}.zip`,
    sourceItemId: archive.bundleAssetId,
    sourceSha256: archive.bundleSha256,
  })
})

function safeCampaignSegment(campaignId: string): string {
  return campaignId.toLowerCase().replace(/[^a-z0-9._-]+/gu, '-').slice(0, 96)
}
