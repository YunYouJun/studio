import type { Campaign, StudioProject } from './types'

export function normalizeProjectUrl(value: string): string {
  const url = new URL(value)
  url.hash = ''
  url.hostname = url.hostname.toLowerCase()
  url.pathname = url.pathname.replace(/\/+$/u, '') || '/'
  return url.toString()
}

export function createProjectIdFromUrl(value: string): string {
  const normalized = normalizeProjectUrl(value)
  const url = new URL(normalized)
  const slug = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) ?? url.hostname)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z\d]+/gu, '-')
    .replace(/^-|-$/gu, '')
    .slice(0, 42) || 'project'
  let hash = 2166136261
  for (const character of normalized)
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  return `${slug}-${(hash >>> 0).toString(36)}`
}

export function getCampaignProjectId(campaign: Pick<Campaign, 'projectId' | 'projectUrl'>): string {
  return campaign.projectId ?? createProjectIdFromUrl(campaign.projectUrl)
}

export function mergeCampaignProjects(
  campaigns: Array<Pick<Campaign, 'createdAt' | 'projectId' | 'projectUrl' | 'updatedAt'>>,
  projects: StudioProject[],
): StudioProject[] {
  const byId = new Map(projects.map(project => [project.id, project]))

  for (const campaign of campaigns) {
    const id = getCampaignProjectId(campaign)
    if (byId.has(id))
      continue
    const canonicalUrl = normalizeProjectUrl(campaign.projectUrl)
    const url = new URL(canonicalUrl)
    const fallbackTitle = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) ?? url.hostname)
    byId.set(id, {
      aliases: [],
      canonicalUrl,
      createdAt: campaign.createdAt,
      id,
      revision: 1,
      title: fallbackTitle,
      updatedAt: campaign.updatedAt,
    })
  }

  return [...byId.values()].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
}
