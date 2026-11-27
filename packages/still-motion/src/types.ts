export type DirectorPresetId = 'mozuya-overdrive' | 'kinetic-cut' | 'dreamy-atelier'

export interface SoftChainConfig {
  pinStart: number
  pinEnd: number
  windAmp: number
  lagGain: number
  rotGain: number
  stiff: number
  damp: number
  freq: number
  phase: number
}

export interface RigLayer {
  id: string
  file: string
  parent: 'root' | 'torso' | 'head' | 'staff' | 'ahoge' | 'arm_left' | 'arm_right'
  renderOrder: number
  zOffset?: number
  kParallax?: number
  expr?: 'cool' | 'overdrive' | 'eyes_open' | 'eyes_closed' | 'smile_mouth' | 'open_mouth'
  softChain?: SoftChainConfig
}

export interface StillMotionRig {
  version: 'still-motion-rig/v2'
  theme: 'overdrive' | 'dreamy'
  charFit: 'cover' | 'contain'
  charSize: [number, number]
  faceFocusY: number
  scene: {
    bg_far: string
    bg_mid?: string
    fg_shards?: string
  }
  pivots: {
    hips: [number, number]
    neck: [number, number]
    staffPivot?: [number, number]
    shoulderLeft?: [number, number]
    shoulderRight?: [number, number]
  }
  layers: RigLayer[]
}

export interface DirectorBeats {
  bpm: number
  duration: number
  shot1End: number
  shot2End: number
  drop1: number
  orbitStart: number
  drop2: number
  heroSettle: number
}

export interface DirectorOptics {
  aperture: number
  bloom: number
  chromatic: number
  barrelGain: number
  radialBlurGain: number
  lightSweepGain: number
  impactEnabled: boolean
  prismsEnabled: boolean
  sparkCount: number
}

export interface DirectorTypography {
  backTitle: string
  backSubtitle: string
  frontTitle: string
  frontBadge: string
  showBack: boolean
  showFront: boolean
}

export interface StillMotionDirector {
  version: 'still-motion-director/v1'
  preset: DirectorPresetId
  beats: DirectorBeats
  optics: DirectorOptics
  typography: DirectorTypography
}

export interface PoseOverride {
  enabled: boolean
  headDeg: number
  propDeg: number
  expression: 'auto' | 'cool' | 'overdrive'
  hiddenLayers: string[]
}

export interface PreviewFile {
  content: string
  contentType: string
}

export interface StillMotionState {
  rig: StillMotionRig
  director: StillMotionDirector
  rigPath: string
  directorPath: string
  directorHash: string
  assetRoot: string
  hasAudio: boolean
}

export interface BuiltProject {
  version: 'still-motion-build/v1'
  outDir: string
  duration: number
  fps: number
  preset: DirectorPresetId
  rigSha256: string
  directorSha256: string
  compositionSha256: string
  layerCount: number
}
