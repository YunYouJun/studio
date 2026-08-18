import type { CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'
import { createCampaignArchiveArtifact, createCampaignArchivePlan } from '../../../utils/campaign-archive'
import { verifyCampaignArchiveArtifact } from '../../../utils/campaign-archive-drive'
import { getNextCampaignArchiveVersion } from '../../../utils/campaign-archive-version'
import { resolveRequiredSupersedesArchiveId } from '../../../utils/campaign-archive-workflows'
import { getStudioDriveConsumer } from '../../../utils/drive-consumer'
import { sendFeishuArchiveApprovalNotification } from '../../../utils/feishu-notifier'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'
import { getStudioRepository } from '../../../utils/studio-repository'
import { createCampaignArchiveSchema } from '../../../utils/studio-schemas'
import { readStudioBody } from '../../../utils/studio-validation'

const PREVIEW_TTL_MS = 15 * 60 * 1000

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const input = await readStudioBody(event, createCampaignArchiveSchema)
  const createdAt = new Date(input.createdAt)
  if (Math.abs(Date.now() - createdAt.getTime()) > PREVIEW_TTL_MS)
    throw createError({ statusCode: 409, statusMessage: 'Campaign archive preview expired; preview again' })

  const { repository } = getStudioRepository(event)
  const { campaign } = await repository.reconcileCampaignContent(user.uid, campaignId)
  const workspaceRevision = await repository.getCampaignWorkspace(user.uid, campaignId)
  if (!workspaceRevision)
    throw createError({ statusCode: 404, statusMessage: 'Campaign workspace was not found' })
  if (campaign.revision !== input.expectedRevision)
    throw createError({ statusCode: 409, statusMessage: 'Campaign changed since archive preview' })
  if (workspaceRevision.contentRef.commitSha !== input.expectedCommitSha)
    throw createError({ statusCode: 409, statusMessage: 'Campaign Git content changed since archive preview' })
  const handoffs = input.handoffIds.map((handoffId) => {
    const handoff = workspaceRevision.workspace.handoffs.find(candidate => candidate.id === handoffId)
    if (!handoff)
      throw createError({ statusCode: 409, statusMessage: `Campaign handoff was not found at the pinned Git commit: ${handoffId}` })
    return handoff
  })

  const plan = createCampaignArchivePlan({
    archiveId: input.archiveId,
    archiveVersion: input.archiveVersion,
    campaign,
    contentRef: workspaceRevision.contentRef,
    createdAt,
    handoffs,
    platforms: input.platforms,
  })
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const reusable = archives.find(archive => archive.inputHash === plan.inputHash && archive.status === 'pending_approval')
  if (reusable)
    return { archive: reusable, reused: true }
  const expectedVersion = getNextCampaignArchiveVersion(archives.map(archive => archive.archiveVersion), createdAt)
  if (input.archiveVersion !== expectedVersion)
    throw createError({ statusCode: 409, statusMessage: 'Campaign archive version was allocated elsewhere; preview again' })

  const deliverableIds = [
    ...plan.manifest.platforms.map(item => `platform:${item.platform}`),
    ...plan.manifest.handoffs.map(item => `handoff:${item.id}`),
  ]
  const requiredSupersedesArchiveId = resolveRequiredSupersedesArchiveId(archives, input.archiveVersion, deliverableIds)
  if (input.supersedesArchiveId !== requiredSupersedesArchiveId) {
    throw createError({
      statusCode: 409,
      statusMessage: requiredSupersedesArchiveId
        ? 'Archive supersession changed since preview; preview again'
        : 'Supersedes archive is not older, overlapping and unexecuted',
    })
  }

  const artifact = createCampaignArchiveArtifact(plan)
  if (input.bundleSha256.toLowerCase() !== artifact.sha256)
    throw createError({ statusCode: 409, statusMessage: 'Uploaded archive hash does not match final preview' })
  await verifyCampaignArchiveArtifact(
    getStudioDriveConsumer(event, user.uid),
    input.bundleAssetId,
    artifact,
  )

  const archive: CampaignArchiveRecord = {
    archiveId: input.archiveId,
    archiveVersion: input.archiveVersion,
    bundleAssetId: input.bundleAssetId,
    bundleSha256: artifact.sha256,
    campaignId,
    contentRef: plan.manifest.contentRef,
    createdAt: input.createdAt,
    deliverables: [
      ...plan.manifest.platforms.map(item => ({
        assetHashes: getArchiveAssetHashes(plan.manifest.assets, item.assetIds),
        contentHash: item.contentHash,
        id: `platform:${item.platform}`,
        kind: 'platform' as const,
        platform: item.platform,
        status: 'pending_approval' as const,
      })),
      ...plan.manifest.handoffs.map(item => ({
        assetHashes: getArchiveAssetHashes(plan.manifest.assets, item.assetIds),
        contentHash: item.contentHash,
        id: `handoff:${item.id}`,
        kind: 'handoff' as const,
        status: 'pending_approval' as const,
      })),
    ],
    inputHash: plan.inputHash,
    manifestHash: plan.manifestHash,
    provider: 'drive',
    schemaVersion: 1,
    ...(plan.manifest.source ? { sourceRevision: plan.manifest.source.sourceRevision } : {}),
    status: 'pending_approval',
    ...(input.supersedesArchiveId ? { supersedesArchiveId: input.supersedesArchiveId } : {}),
  }
  const result = await repository.createCampaignArchive(user.uid, archive)
  const config = useRuntimeConfig(event)
  const notification = result.reused
    ? { detail: 'Existing pending archive reused', status: 'disabled' as const }
    : await sendFeishuArchiveApprovalNotification(String(config.studioFeishuBotWebhookUrl || ''), {
        appOrigin: String(config.public.appOrigin),
        archive: result.archive,
        campaign,
      })
  return { ...result, notification }
})

function getArchiveAssetHashes(
  assets: Array<{ assetId: string, sha256: string }>,
  assetIds: string[],
): Record<string, string> {
  return Object.fromEntries(assetIds.map((assetId) => {
    const asset = assets.find(candidate => candidate.assetId === assetId)
    if (!asset)
      throw createError({ statusCode: 500, statusMessage: `Archive manifest asset is missing: ${assetId}` })
    return [assetId, asset.sha256]
  }))
}
