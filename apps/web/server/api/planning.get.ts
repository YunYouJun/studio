import { getCampaignProjectId, getQueuedCampaigns, mergeCampaignProjects } from '@yunyoujun/studio-core'
import { defineEventHandler } from 'h3'
import { requireStudioPlanningActor } from '../utils/studio-auth'
import { getStudioRepository } from '../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const actor = await requireStudioPlanningActor(event)
  const { repository } = getStudioRepository(event)
  const [campaigns, storedProjects, series] = await Promise.all([
    repository.listCampaignControls(actor.user.uid),
    repository.listProjects(actor.user.uid),
    repository.listSeries(actor.user.uid),
  ])
  const projects = mergeCampaignProjects(campaigns, storedProjects)
  const projectTitles = new Map(projects.map(project => [project.id, project.title]))
  const planningCampaigns = campaigns
    .filter(campaign => campaign.stage === 'candidate' || campaign.stage === 'queued')
    .map(campaign => ({
      createdAt: campaign.createdAt,
      id: campaign.id,
      projectId: getCampaignProjectId(campaign),
      projectTitle: projectTitles.get(getCampaignProjectId(campaign)) ?? '',
      projectUrl: campaign.projectUrl,
      promotionReason: campaign.promotionReason ?? '',
      queueRank: campaign.queueRank ?? null,
      revision: campaign.revision,
      seriesId: campaign.series?.seriesId ?? null,
      stage: campaign.stage,
      targetDate: campaign.targetDate ?? null,
      title: campaign.title,
      updatedAt: campaign.updatedAt,
    }))

  return {
    candidates: planningCampaigns.filter(campaign => campaign.stage === 'candidate'),
    projects,
    queue: getQueuedCampaigns(campaigns).map(queued => (
      planningCampaigns.find(campaign => campaign.id === queued.id)
    )).filter(Boolean),
    series: series.map(item => ({ id: item.id, title: item.title })),
  }
})
