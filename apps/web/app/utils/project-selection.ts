import type { StudioProject } from '@yunyoujun/studio-core'

export function findProjects(projects: StudioProject[], query: string): StudioProject[] {
  const exact = projects.find(project => project.id === query)
  if (exact)
    return [exact]
  const normalized = query.trim().toLowerCase()
  if (!normalized)
    return []
  return projects.filter(project => [project.title, ...project.aliases].some(name => name.trim().toLowerCase() === normalized))
}
