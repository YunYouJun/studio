import type { StillMotionDirector, StillMotionRig } from './types'
import { z } from 'zod'
import { DEFAULT_DIRECTOR, DIRECTOR_PRESET_OPTIONS } from './constants'

const pivotTuple = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])

const softChainSchema = z.object({
  pinStart: z.number().min(0).max(1),
  pinEnd: z.number().min(0).max(1),
  windAmp: z.number().min(0).max(60),
  lagGain: z.number().min(0).max(120),
  rotGain: z.number().min(0).max(2),
  stiff: z.number().positive(),
  damp: z.number().nonnegative(),
  freq: z.number().nonnegative(),
  phase: z.number(),
})

export const rigLayerSchema = z.object({
  id: z.string().min(1),
  file: z.string().min(1),
  parent: z.enum(['root', 'torso', 'head', 'staff', 'ahoge', 'arm_left', 'arm_right']),
  renderOrder: z.number(),
  zOffset: z.number().optional(),
  kParallax: z.number().optional(),
  expr: z.enum(['cool', 'overdrive', 'eyes_open', 'eyes_closed', 'smile_mouth', 'open_mouth']).optional(),
  softChain: softChainSchema.optional(),
})

export const rigSchema = z.object({
  version: z.literal('still-motion-rig/v2'),
  theme: z.enum(['overdrive', 'dreamy']),
  charFit: z.enum(['cover', 'contain']),
  charSize: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  faceFocusY: z.number().min(0.05).max(0.95),
  scene: z.object({
    bg_far: z.string().min(1),
    bg_mid: z.string().min(1).optional(),
    fg_shards: z.string().min(1).optional(),
  }),
  pivots: z.object({
    hips: pivotTuple,
    neck: pivotTuple,
    staffPivot: pivotTuple.optional(),
    shoulderLeft: pivotTuple.optional(),
    shoulderRight: pivotTuple.optional(),
  }),
  layers: z.array(rigLayerSchema).min(1),
}).superRefine((rig, ctx) => {
  const seen = new Set<string>()
  for (const [idx, layer] of rig.layers.entries()) {
    if (seen.has(layer.id)) {
      ctx.addIssue({
        code: 'custom',
        path: ['layers', idx, 'id'],
        message: `重复的图层 ID：${layer.id}`,
      })
    }
    seen.add(layer.id)
  }
})

export const directorSchema = z.object({
  version: z.literal('still-motion-director/v1'),
  preset: z.enum(['mozuya-overdrive', 'kinetic-cut', 'dreamy-atelier']),
  beats: z.object({
    bpm: z.number().min(60).max(220),
    duration: z.number().min(3).max(30),
    shot1End: z.number().positive(),
    shot2End: z.number().positive(),
    drop1: z.number().positive(),
    orbitStart: z.number().positive(),
    drop2: z.number().positive(),
    heroSettle: z.number().positive(),
  }),
  optics: z.object({
    aperture: z.number().min(0).max(20),
    bloom: z.number().min(0).max(0.6),
    chromatic: z.number().min(0).max(0.015),
    barrelGain: z.number().min(0).max(2),
    radialBlurGain: z.number().min(0).max(2),
    lightSweepGain: z.number().min(0).max(2),
    impactEnabled: z.boolean(),
    prismsEnabled: z.boolean(),
    sparkCount: z.number().int().min(0).max(60),
  }),
  typography: z.object({
    backTitle: z.string().max(40),
    backSubtitle: z.string().max(80),
    frontTitle: z.string().max(80),
    frontBadge: z.string().max(80),
    showBack: z.boolean(),
    showFront: z.boolean(),
  }),
}).superRefine((dir, ctx) => {
  const b = dir.beats
  const seq: Array<[keyof typeof b, number]> = [
    ['shot1End', b.shot1End],
    ['shot2End', b.shot2End],
    ['drop1', b.drop1],
    ['orbitStart', b.orbitStart],
    ['drop2', b.drop2],
    ['heroSettle', b.heroSettle],
    ['duration', b.duration],
  ]
  for (let i = 1; i < seq.length; i++) {
    if (seq[i][1] <= seq[i - 1][1]) {
      ctx.addIssue({
        code: 'custom',
        path: ['beats', seq[i][0]],
        message: `节拍点 ${seq[i][0]} (${seq[i][1]}) 必须严格大于 ${seq[i - 1][0]} (${seq[i - 1][1]})`,
      })
    }
  }
})

export function parseRig(input: unknown): StillMotionRig {
  return rigSchema.parse(input)
}

export function parseDirector(input: unknown): StillMotionDirector {
  return directorSchema.parse(input)
}

export function defaultDirectorForRig(rig: StillMotionRig): StillMotionDirector {
  const presetId = rig.theme === 'dreamy' ? 'dreamy-atelier' : 'mozuya-overdrive'
  const preset = DIRECTOR_PRESET_OPTIONS.find(p => p.value === presetId) ?? DIRECTOR_PRESET_OPTIONS[0]
  return {
    ...DEFAULT_DIRECTOR,
    preset: preset.value,
    beats: {
      ...DEFAULT_DIRECTOR.beats,
      bpm: preset.bpm,
    },
    optics: { ...preset.optics },
    typography: rig.theme === 'dreamy'
      ? {
          backTitle: 'NEW LAYER',
          backSubtitle: '原生分层 · 3D 摄像机光学测试',
          frontTitle: 'XIAOYUN ATELIER // 2.5D DEPTH',
          frontBadge: '112 BPM // TRUE 3D CAMERA CHOREOGRAPHY',
          showBack: true,
          showFront: true,
        }
      : { ...DEFAULT_DIRECTOR.typography },
  }
}
