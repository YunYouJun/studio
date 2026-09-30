import type { XiaoyunMotion } from '../src/types'

export const PREVIEW_SPEEDS = [
  { label: '正常速度', value: '1' },
  { label: '半速观察', value: '0.5' },
] as const

export const SWAY_EASINGS: readonly { label: string, value: XiaoyunMotion['sway']['ease'] }[] = [
  { label: '柔和 · Sine', value: 'sine.inOut' },
  { label: '平缓 · Power', value: 'power2.inOut' },
  { label: '鲜明 · Expo', value: 'expo.inOut' },
]

export const FEATURES = [
  { key: 'blink', label: '眨眼' },
  { key: 'mouth', label: '口型' },
  { key: 'hair', label: '头发跟随' },
] as const
