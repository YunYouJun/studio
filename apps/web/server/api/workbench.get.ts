import { calculateWorkbenchMetrics, mergeCampaignProjects, skillRecipes } from '@yunyoujun/studio-core'
import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { requireStudioUser } from '../utils/studio-auth'
import { getStudioCollections, getStudioRepository } from '../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const config = useRuntimeConfig(event)
  const { driver, repository } = getStudioRepository(event)
  const [campaigns, projects, receipts, series] = await Promise.all([
    repository.listCampaigns(user.uid),
    repository.listProjects(user.uid),
    repository.listReceipts(user.uid, 30),
    repository.listSeries(user.uid),
  ])

  return {
    campaigns,
    metrics: calculateWorkbenchMetrics(campaigns),
    projects: mergeCampaignProjects(campaigns, projects),
    receipts,
    series,
    skills: skillRecipes,
    sync: {
      collection: getStudioCollections().campaigns,
      driver,
      environment: driver === 'cloudbase' ? String(config.studioCloudbaseEnvId || '') : 'local preview',
      lastSyncedAt: new Date().toISOString(),
      ready: true,
    },
  }
})
