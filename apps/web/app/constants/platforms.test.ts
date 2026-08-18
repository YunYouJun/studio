import { PLATFORM_IDS } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { PLATFORM_ICON_CLASSES, PLATFORM_ICON_COLORS, PLATFORM_PREVIEW_PRESETS } from './platforms'

describe('platform preview presets', () => {
  it('defines one simulated preview for every supported platform', () => {
    expect(Object.keys(PLATFORM_PREVIEW_PRESETS).sort()).toEqual([...PLATFORM_IDS].sort())
  })

  it('uses platform-appropriate layouts for the main publication shapes', () => {
    expect(PLATFORM_PREVIEW_PRESETS.x.layout).toBe('feed')
    expect(PLATFORM_PREVIEW_PRESETS.douyin.layout).toBe('vertical')
    expect(PLATFORM_PREVIEW_PRESETS.wechat_official.layout).toBe('article')
    expect(PLATFORM_PREVIEW_PRESETS.github_release.layout).toBe('release')
  })

  it('defines one Simple Icons class for every supported platform', () => {
    expect(Object.keys(PLATFORM_ICON_CLASSES).sort()).toEqual([...PLATFORM_IDS].sort())
    expect(Object.values(PLATFORM_ICON_CLASSES).every(icon => icon.startsWith('i-simple-icons-'))).toBe(true)
    expect(Object.keys(PLATFORM_ICON_COLORS).sort()).toEqual([...PLATFORM_IDS].sort())
  })
})
