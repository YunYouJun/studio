import { randomUUID } from 'node:crypto'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { createCampaignArchiveArtifact, createCampaignArchivePlan } from '../../../../utils/campaign-archive'
import { createArchiveReview } from '../../../../utils/campaign-archive-review'
import { getNextCampaignArchiveVersion } from '../../../../utils/campaign-archive-version'
import { assertNoActivePublicationDispatch, resolveRequiredSupersedesArchiveId } from '../../../../utils/campaign-archive-workflows'
import { bindPublishedArchive } from '../../../../utils/publication-reconciliation'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'
import { getStudioRepository } from '../../../../utils/studio-repository'
import { previewCampaignArchiveSchema } from '../../../../utils/studio-schemas'
import { readStudioBody } from '../../../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const campaignId = getRouterParam(event, 'id')
  if (!campaignId)
    throw createError({ statusCode: 400, statusMessage: 'Campaign ID is required' })
  const input = await readStudioBody(event, previewCampaignArchiveSchema)
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
  assertNoActivePublicationDispatch(campaign)
  const workspaceRevision = await repository.getCampaignWorkspace(user.uid, campaignId)
  if (!workspaceRevision)
    throw createError({ statusCode: 404, statusMessage: 'Campaign workspace was not found' })
  if (campaign.revision !== input.expectedRevision)
    throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
  if (workspaceRevision.contentRef.commitSha !== input.expectedCommitSha)
    throw createError({ statusCode: 409, statusMessage: 'Campaign content changed in another session' })
  const handoffs = input.handoffIds.map((handoffId) => {
    const handoff = workspaceRevision.workspace.handoffs.find(candidate => candidate.id === handoffId)
    if (!handoff)
      throw createError({ statusCode: 409, statusMessage: `Campaign handoff was not found at the pinned snapshot: ${handoffId}` })
    return handoff
  })

  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const createdAt = new Date()
  const plan = createCampaignArchivePlan({
    archiveId: `archive-${randomUUID()}`,
    archiveVersion: getNextCampaignArchiveVersion(archives.map(archive => archive.archiveVersion), createdAt),
    campaign,
    contentRef: workspaceRevision.contentRef,
    createdAt,
    handoffs,
    platforms: input.platforms,
  })
  const reusable = archives.find(archive => archive.inputHash === plan.inputHash && ['pending_approval', 'published'].includes(archive.status))
  if (reusable) {
    const publications = bindPublishedArchive(reusable, campaign)
    if (publications !== campaign.publications)
      await repository.updateCampaign(user.uid, campaignId, campaign.revision, { publications })
    return { archive: reusable, reused: true }
  }

  return {
    artifact: createCampaignArchiveArtifact(plan),
    campaignRevision: campaign.revision,
    contentRef: workspaceRevision.contentRef,
    createdAt: plan.manifest.createdAt,
    inputHash: plan.inputHash,
    manifest: plan.manifest,
    manifestHash: plan.manifestHash,
    reused: false,
    review: createArchiveReview(plan.manifest, plan.textFiles),
    supersedesArchiveId: resolveRequiredSupersedesArchiveId(archives, plan.manifest.archiveVersion, [
      ...plan.manifest.platforms.map(item => `platform:${item.platform}`),
      ...plan.manifest.handoffs.map(item => `handoff:${item.id}`),
    ]),
    textFiles: plan.textFiles,
  }
})
