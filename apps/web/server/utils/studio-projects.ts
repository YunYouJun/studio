import type { Campaign, StudioProject } from '@yunyoujun/studio-core'
import type { StudioRepository } from './studio-repository'
import { mergeCampaignProjects, normalizeProjectUrl } from '@yunyoujun/studio-core'
import { createStudioProject } from './studio-factories'

interface ResolveProjectInput {
  canonicalUrl?: string
  projectId?: string
  title?: string
}

export async function resolveStudioProject(
  repository: StudioRepository,
  ownerUid: string,
  campaigns: Campaign[],
  input: ResolveProjectInput,
): Promise<StudioProject> {
  const storedProjects = await repository.listProjects(ownerUid)
  if (input.projectId) {
    const stored = storedProjects.find(project => project.id === input.projectId)
    if (stored)
      return stored
    const derived = mergeCampaignProjects(campaigns, storedProjects).find(project => project.id === input.projectId)
    if (!derived)
      throw new Error('Project was not found')
    return persistProject(repository, ownerUid, derived)
  }

  if (!input.canonicalUrl || !input.title)
    throw new Error('A new project requires a title and canonical URL')

  const canonicalUrl = normalizeProjectUrl(input.canonicalUrl)
  const exact = mergeCampaignProjects(campaigns, storedProjects)
    .find(project => normalizeProjectUrl(project.canonicalUrl) === canonicalUrl)
  if (exact) {
    const stored = storedProjects.find(project => project.id === exact.id)
    return stored ?? persistProject(repository, ownerUid, { ...exact, title: input.title })
  }

  return persistProject(repository, ownerUid, createStudioProject({ canonicalUrl, title: input.title }))
}

async function persistProject(
  repository: StudioRepository,
  ownerUid: string,
  project: StudioProject,
): Promise<StudioProject> {
  try {
    return await repository.createProject(ownerUid, project)
  }
  catch (error) {
    const existing = await repository.getProject(ownerUid, project.id)
    if (existing)
      return existing
    throw error
  }
}
