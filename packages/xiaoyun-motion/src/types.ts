import type { z } from 'zod'
import type { motionSchema } from './schema'

export type XiaoyunMotion = z.infer<typeof motionSchema>

export interface PreviewFile {
  content: string
  contentType: string
}

export interface FaceRegion {
  mask: string
  origin: string
  closed: string
  lash?: string
  indices: number[]
}

export interface CharacterRig {
  version: 'xiaoyun-rig/v1'
  sourceSha256: string
  sourceOpacity: number
  sourceScale: number
  pivot: string
  features: Record<'left' | 'right' | 'mouth', FaceRegion>
  hairOcclusion: { mask: string, indices: number[] }
  hair: { name: string, delay: number, gain: number, geometry: string, gradient: string }[]
}

export interface CharacterAssets {
  source: string
  sourceSha256: string
  rig: CharacterRig
  rigSha256: string
}
