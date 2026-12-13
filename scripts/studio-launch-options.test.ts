import { describe, expect, it } from 'vitest'
import { resolveStudioLaunchPath } from './studio-launch-options.mjs'

describe('studio startup', () => {
  it('defaults to review and retains recording setup without a Campaign ID', () => {
    expect(resolveStudioLaunchPath({ recording: true })).toBe('/recordings')
    expect(resolveStudioLaunchPath({})).toBe('/review')
  })
  it('preserves the explicit local-script and campaign shortcuts', () => {
    expect(resolveStudioLaunchPath({ recording: true, campaign: 'episode-01' })).toBe('/recordings/episode-01')
    expect(resolveStudioLaunchPath({ campaign: 'episode-01' })).toBe('/?campaign=episode-01')
    expect(resolveStudioLaunchPath({ project: '云乐坊' })).toBe(`/projects/${encodeURIComponent('云乐坊')}`)
  })
  it('rejects ambiguous destinations and path traversal', () => {
    expect(() => resolveStudioLaunchPath({ project: 'demo', recording: true })).toThrow('--project')
    expect(() => resolveStudioLaunchPath({ project: 'demo', campaign: 'episode-01' })).toThrow('--project')
    expect(() => resolveStudioLaunchPath({ campaign: '../private', recording: true })).toThrow('--campaign')
    expect(() => resolveStudioLaunchPath({ campaign: '' })).toThrow('--campaign')
  })
})
