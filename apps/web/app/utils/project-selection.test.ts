import type { StudioProject } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { findProjects } from './project-selection'

function project(id: string, title: string, aliases: string[] = []): StudioProject {
  return { id, title, aliases, canonicalUrl: 'https://example.com', createdAt: '', updatedAt: '', revision: 1 }
}

describe('findProjects', () => {
  const projects = [project('ak-ui-one', 'ak-ui', ['ark']), project('ak-ui-two', 'ak-ui'), project('other', 'ak-ui-one')]
  it('prefers exact IDs over matching names', () => {
    expect(findProjects(projects, 'ak-ui-one').map(item => item.id)).toEqual(['ak-ui-one'])
  })
  it('keeps ambiguous names for explicit selection', () => {
    expect(findProjects(projects, ' AK-UI ').map(item => item.id)).toEqual(['ak-ui-one', 'ak-ui-two'])
  })
  it('supports aliases without guessing ID prefixes', () => {
    expect(findProjects(projects, 'ark').map(item => item.id)).toEqual(['ak-ui-one'])
    expect(findProjects(projects, 'ak')).toEqual([])
    expect(findProjects(projects, '')).toEqual([])
  })
})
