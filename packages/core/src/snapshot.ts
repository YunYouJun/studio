import type { Campaign, WorkbenchMetrics, WorkbenchSnapshot } from './types'
import { demoCampaigns } from './campaigns'
import { getCampaignWorkbenchView } from './planning'
import { mergeCampaignProjects } from './projects'
import { defaultContentSeries } from './series'
import { skillRecipes } from './skills'

export function calculateWorkbenchMetrics(campaigns: Campaign[]): WorkbenchMetrics {
  return {
    activeCampaigns: campaigns.filter(campaign => getCampaignWorkbenchView(campaign.stage) === 'production').length,
    candidateCampaigns: campaigns.filter(campaign => campaign.stage === 'candidate').length,
    queuedCampaigns: campaigns.filter(campaign => campaign.stage === 'queued').length,
    readyToPublish: campaigns.filter(campaign => campaign.stage === 'recorded').length,
    recordedLinks: campaigns.flatMap(campaign => campaign.publications).filter(publication => publication.url).length,
  }
}

export function createWorkbenchSnapshot(): WorkbenchSnapshot {
  const now = new Date().toISOString()

  return {
    campaigns: demoCampaigns,
    metrics: calculateWorkbenchMetrics(demoCampaigns),
    projects: mergeCampaignProjects(demoCampaigns, []),
    receipts: [],
    series: defaultContentSeries,
    skills: skillRecipes,
    sync: {
      collection: 'studio_campaigns',
      driver: 'memory',
      environment: 'local preview',
      lastSyncedAt: now,
      ready: true,
    },
  }
}
