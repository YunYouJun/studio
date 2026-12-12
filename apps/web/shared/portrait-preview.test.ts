import { describe, expect, it } from 'vitest'
import {
  classifyPortraitPoint,
  PORTRAIT_CANVAS,
  PORTRAIT_DEVICE_PRESETS,
  PORTRAIT_PLATFORM_META,
  PORTRAIT_SAFE_ZONES,
} from './portrait-preview'

describe('portrait preview contract', () => {
  it('exposes the 1080×1920 canvas, device presets and platform meta', () => {
    expect(PORTRAIT_CANVAS).toEqual({ width: 1080, height: 1920 })
    expect(PORTRAIT_DEVICE_PRESETS.map(preset => preset.id)).toEqual(['iphone-195-9', 'android-20-9', 'standard-9-16'])
    expect(PORTRAIT_DEVICE_PRESETS.find(preset => preset.id === 'android-20-9')?.cropPerSidePct).toBe(5.6)
    for (const [mode, meta] of Object.entries(PORTRAIT_PLATFORM_META))
      expect(meta.id).toBe(mode)
    expect(PORTRAIT_SAFE_ZONES.captionCeilingY).toBe(1330)
    expect(PORTRAIT_SAFE_ZONES.upper.x + PORTRAIT_SAFE_ZONES.upper.width).toBe(984)
    expect(PORTRAIT_SAFE_ZONES.lowerSafe.x + PORTRAIT_SAFE_ZONES.lowerSafe.width).toBe(860)
  })
})

describe('classifyPortraitPoint', () => {
  it.each([
    [540, 100, 'top-chrome', 'danger'],
    [540, 239, 'top-chrome', 'danger'],
    [540, 1330, 'bottom-caption', 'danger'],
    [100, 1800, 'bottom-caption', 'danger'],
    [890, 880, 'right-rail', 'danger'],
    [1000, 1200, 'right-rail', 'danger'],
    [220, 1185, 'left-friend-rail', 'caution'],
    [50, 1329, 'left-friend-rail', 'caution'],
    [540, 240, 'upper', 'safe'],
    [96, 500, 'upper', 'safe'],
    [984, 819, 'upper', 'safe'],
    [540, 820, 'lower-mid', 'safe'],
    [190, 1184, 'lower-mid', 'safe'],
    [221, 1185, 'lower-safe', 'safe'],
    [860, 1329, 'lower-safe', 'safe'],
    [95, 500, 'side-crop-margin', 'caution'],
    [985, 500, 'side-crop-margin', 'caution'],
    [150, 1000, 'side-crop-margin', 'caution'],
    [875, 1250, 'side-crop-margin', 'caution'],
  ] as const)('classifies (%d, %d) as %s', (x, y, zoneId, severity) => {
    const verdict = classifyPortraitPoint(x, y)
    expect(verdict.zoneId).toBe(zoneId)
    expect(verdict.severity).toBe(severity)
    expect(verdict.label).toBeTruthy()
    expect(verdict).toMatchObject({ x, y })
  })

  it('clamps out-of-canvas and non-finite coordinates', () => {
    expect(classifyPortraitPoint(-50, -50)).toMatchObject({ x: 0, y: 0, zoneId: 'top-chrome' })
    expect(classifyPortraitPoint(5000, 5000)).toMatchObject({ x: 1080, y: 1920, zoneId: 'bottom-caption' })
    expect(classifyPortraitPoint(-10, 500)).toMatchObject({ x: 0, y: 500, zoneId: 'side-crop-margin' })
    expect(classifyPortraitPoint(2000, 1000)).toMatchObject({ x: 1080, y: 1000, zoneId: 'right-rail' })
    expect(classifyPortraitPoint(Number.NaN, 500)).toMatchObject({ x: 0, zoneId: 'side-crop-margin' })
  })
})
