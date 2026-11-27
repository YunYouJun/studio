import type { DirectorOptics, DirectorPresetId, StillMotionDirector } from './types'

export const DEFAULT_PORT = 3034

export const SHOT_MARKERS = [
  { id: 's1', label: 'S1 眼部特写', timeKey: null as null | keyof StillMotionDirector['beats'] },
  { id: 's2', label: 'S2 荷兰角甩枪', timeKey: 'shot1End' },
  { id: 's3', label: 'S3 冲击蓄力', timeKey: 'shot2End' },
  { id: 's4', label: 'S4 Drop 觉醒', timeKey: 'drop1' },
  { id: 's5', label: 'S5 3D 环绕', timeKey: 'orbitStart' },
  { id: 's6', label: 'S6 滑动变焦', timeKey: 'drop2' },
  { id: 's7', label: 'S7 英雄定格', timeKey: 'heroSettle' },
] as const

export const DIRECTOR_PRESET_OPTIONS: ReadonlyArray<{
  label: string
  value: DirectorPresetId
  optics: DirectorOptics
  bpm: number
}> = [
  {
    label: '百舌谷多机位（Overdrive）',
    value: 'mozuya-overdrive',
    bpm: 136,
    optics: {
      aperture: 11.5,
      bloom: 0.17,
      chromatic: 0.0016,
      barrelGain: 1.0,
      radialBlurGain: 1.0,
      lightSweepGain: 0.68,
      impactEnabled: true,
      prismsEnabled: true,
      sparkCount: 44,
    },
  },
  {
    label: '强卡点推拉（Kinetic Cut）',
    value: 'kinetic-cut',
    bpm: 128,
    optics: {
      aperture: 9.8,
      bloom: 0.15,
      chromatic: 0.0022,
      barrelGain: 0.85,
      radialBlurGain: 0.8,
      lightSweepGain: 0.4,
      impactEnabled: true,
      prismsEnabled: true,
      sparkCount: 28,
    },
  },
  {
    label: '柔焦呼吸（Dreamy Atelier）',
    value: 'dreamy-atelier',
    bpm: 112,
    optics: {
      aperture: 12.6,
      bloom: 0.13,
      chromatic: 0.0009,
      barrelGain: 0.15,
      radialBlurGain: 0.0,
      lightSweepGain: 0.15,
      impactEnabled: false,
      prismsEnabled: true,
      sparkCount: 18,
    },
  },
]

export const DEFAULT_DIRECTOR: StillMotionDirector = {
  version: 'still-motion-director/v1',
  preset: 'mozuya-overdrive',
  beats: {
    bpm: 136,
    duration: 10,
    shot1End: 1.7647,
    shot2End: 3.0882,
    drop1: 3.5294,
    orbitStart: 5.2941,
    drop2: 7.0588,
    heroSettle: 8.8235,
  },
  optics: { ...DIRECTOR_PRESET_OPTIONS[0].optics },
  typography: {
    backTitle: 'OVERDRIVE',
    backSubtitle: '「 不断枪质检 · 七段蒙太奇 · 景深拉焦 」',
    frontTitle: 'XIAOYUN // MOZUYA LAYER-04 // OVERDRIVE',
    frontBadge: '136 BPM // TRUE 3D CAMERA CHOREOGRAPHY',
    showBack: true,
    showFront: true,
  },
}
