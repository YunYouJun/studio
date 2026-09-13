import type { H3Event } from 'h3'
import { createError, getRouterParam } from 'h3'
import { assertCampaignPublicationAuthorizedByArchive } from './campaign-archive-workflows'
import { requireStudioPlanningActor } from './studio-auth'
import { getStudioRepository } from './studio-repository'
import { platformSchema } from './studio-schemas'

export async function readPublicationExecution(event: H3Event, allowPublished = false) {
  const { user } = await requireStudioPlanningActor(event)
  const campaignId = getRouterParam(event, 'id') ?? ''
  const platform = platformSchema.parse(getRouterParam(event, 'platform'))
  const { repository } = getStudioRepository(event)
  const campaign = await repository.getCampaign(user.uid, campaignId)
  if (!campaign)
    throw createError({ statusCode: 404, statusMessage: 'Campaign not found' })
  const publication = campaign.publications.find(item => item.platform === platform)
  if (!publication || !(publication.status === 'publishing' || (allowPublished && publication.status === 'published')) || !publication.dispatch?.attemptId.startsWith('codex-'))
    throw createError({ statusCode: 409, statusMessage: 'No active automatic publication' })
  if (!allowPublished && !['in_progress', 'unknown'].includes(publication.dispatch.state))
    throw createError({ statusCode: 409, statusMessage: '当前执行已经结束。' })
  const archives = await repository.listCampaignArchives(user.uid, campaignId)
  const archive = publication.status === 'published'
    ? archives.find(item => item.archiveId === publication.dispatch?.archiveId)
    : assertCampaignPublicationAuthorizedByArchive(campaign, archives, platform)
  if (!archive || archive.archiveId !== publication.dispatch.archiveId)
    throw createError({ statusCode: 409, statusMessage: 'Archive execution binding changed' })
  return { archive, campaign, platform, publication, repository, user }
}
