import { randomUUID } from 'node:crypto'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { z } from 'zod'
import { useRuntimeConfig } from '#imports'
import { AUTOMATIC_PUBLICATION_PLATFORMS } from '../../../../../../../shared/publication-automation'
import { consumeAuthorizedArchiveExecutionLease, issueAuthorizedArchiveExecutionLease } from '../../../../../../utils/campaign-archive-lease-service'
import { readArchiveBundle } from '../../../../../../utils/campaign-archive-references'
import { createArchiveReview } from '../../../../../../utils/campaign-archive-review'
import { assertCampaignPublicationAuthorizedByArchive } from '../../../../../../utils/campaign-archive-workflows'
import { getStudioDriveConsumer } from '../../../../../../utils/drive-consumer'
import { requireLocalCodexAccess } from '../../../../../../utils/local-codex-access'
import { getLocalCodexManager } from '../../../../../../utils/local-codex-manager'
import { buildPublicationInstruction, getAutomaticPublication } from '../../../../../../utils/publication-automation'
import { getStudioRepository } from '../../../../../../utils/studio-repository'
import { readStudioBody } from '../../../../../../utils/studio-validation'
import { beginCampaignPublicationDispatch, finishCampaignPublicationDispatch } from '../../../../../../utils/studio-workflows'

export default defineEventHandler(async (event) => {
  const user = await requireLocalCodexAccess(event, { mutation: true })
  const config = useRuntimeConfig(event)
  if (!String(config.studioAutomationToken || '') || String(config.studioAutomationUserId) !== user.uid)
    throw createError({ statusCode: 503, statusMessage: '本地执行回写凭据未配置或与当前账号不一致。' })
  const { platform } = await readStudioBody(event, z.object({ platform: z.enum(AUTOMATIC_PUBLICATION_PLATFORMS) }))
  const campaignId = getRouterParam(event, 'id') ?? ''
  const archiveId = getRouterParam(event, 'archiveId') ?? ''
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign not found' })
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const archive = assertCampaignPublicationAuthorizedByArchive(campaign, archives, platform)
  if (archive.archiveId !== archiveId)
    throw createError({ statusCode: 409, statusMessage: '批准的归档版本已变化，请重新查看。' })
  const manager = getLocalCodexManager(event)
  await manager.assertAvailable()
  const bundle = await readArchiveBundle(getStudioDriveConsumer(event, user.uid), archive)
  const item = createArchiveReview(bundle.manifest, bundle.files).items.find(item => item.platform === platform)
  if (!item)
    throw createError({ statusCode: 409, statusMessage: '归档缺少该平台的预览内容。' })
  const existing = campaign.publications.find(item => item.platform === platform)?.dispatch
  if (existing?.archiveId === archiveId && existing.attemptId.startsWith('codex-') && existing.state === 'unknown') {
    const conversation = await manager.startTurn({
      campaign,
      ownerUid: user.uid,
      publication: true,
      instruction: buildPublicationInstruction({ archive, attemptId: existing.attemptId, item, platform, reconcileOnly: true }),
    })
    return { attemptId: existing.attemptId, campaign, conversation, reconciliation: true }
  }
  getAutomaticPublication(archive, campaign, platform)
  const attemptId = `codex-${randomUUID()}`
  const lease = await issueAuthorizedArchiveExecutionLease({ archive, archives, deliverableId: `platform:${platform}`, ownerUid: user.uid, repository })
  await consumeAuthorizedArchiveExecutionLease({ archive, archives, campaignId, deliverableId: `platform:${platform}`, leaseId: lease.leaseId, ownerUid: user.uid, repository })
  // Consume authorization before claiming the Campaign. A lease failure cannot leave a false in-progress dispatch;
  // the revision CAS remains the only gate that lets one racing caller reach the external executor.
  const update = beginCampaignPublicationDispatch(campaign, campaign.revision, platform, user.uid, { archiveId, attemptId })
  const dispatching = await repository.updateCampaign(user.uid, campaignId, campaign.revision, update)
  // On startup failure keep the durable claim; never blindly replay an uncertain external operation.
  const conversation = await manager.startTurn({ campaign: dispatching, ownerUid: user.uid, publication: true, instruction: buildPublicationInstruction({ archive, attemptId, item, platform }) }).catch(async (error) => {
    const latest = await repository.getCampaign(user.uid, campaignId)
    const dispatch = latest?.publications.find(item => item.platform === platform)?.dispatch
    if (latest && dispatch?.attemptId === attemptId && dispatch.state === 'in_progress') {
      await repository.updateCampaign(user.uid, campaignId, latest.revision, finishCampaignPublicationDispatch(latest, latest.revision, platform, attemptId, {
        outcome: 'unknown',
        errorCode: 'EXECUTOR_START_UNCERTAIN',
        errorMessage: 'Codex 启动未确认，请查看任务并核对平台，禁止重复提交。',
      }))
    }
    throw error
  })
  return { attemptId, campaign: dispatching, conversation }
})
