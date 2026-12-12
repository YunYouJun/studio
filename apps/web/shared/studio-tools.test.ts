import { describe, expect, it } from 'vitest'
import {
  groupStudioToolsByStage,
  searchStudioTools,
  STUDIO_TOOL_STAGES,
  STUDIO_TOOLS,
} from './studio-tools'

describe('studio tools registry', () => {
  it('assigns unique ids and valid action targets for every tool', () => {
    const ids = new Set<string>()
    const stageIds = new Set(STUDIO_TOOL_STAGES.map(stage => stage.id))

    for (const tool of STUDIO_TOOLS) {
      expect(ids.has(tool.id)).toBe(false)
      ids.add(tool.id)
      expect(stageIds.has(tool.stage)).toBe(true)
      expect(tool.keywords.length).toBeGreaterThan(0)

      if (tool.kind === 'builtin')
        expect(tool.route?.startsWith('/')).toBe(true)
      if (tool.kind === 'cli')
        expect(tool.command?.trim().length).toBeGreaterThan(0)
      if (tool.kind === 'external')
        expect(Boolean(tool.externalKey || tool.externalUrl)).toBe(true)
    }
  })

  it('matches Chinese, English, command aliases and multi-token queries', () => {
    expect(searchStudioTools('小红书').some(tool => tool.id === 'portrait-preview')).toBe(true)
    expect(searchStudioTools('breeze tts').some(tool => tool.id === 'voiceover-mlx')).toBe(true)
    expect(searchStudioTools('stillness').map(tool => tool.id)).toEqual(['video-stillness'])
    expect(searchStudioTools('remotion').some(tool => tool.id === 'video-remotion-init')).toBe(true)
    expect(searchStudioTools('不存在的关键词xyz')).toEqual([])
  })

  it('filters by stage and kind and groups non-empty stages in lifecycle order', () => {
    const cliVideoTools = searchStudioTools('', { stage: 'video', kind: 'cli' })
    expect(cliVideoTools.length).toBeGreaterThan(0)
    expect(cliVideoTools.every(tool => tool.stage === 'video' && tool.kind === 'cli')).toBe(true)

    const grouped = groupStudioToolsByStage(STUDIO_TOOLS)
    expect(grouped.map(group => group.meta.id)).toEqual(['plan', 'audio', 'video', 'publish'])
  })
})
