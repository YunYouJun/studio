import type { PlatformId } from './types'

/** Provenance of the exact text adopted into the Git production snapshot. */
export interface ProductionTextSource {
  adoptedAt: string
  retrievedAt: string
  url: string
  version?: string
}

/** Renderer-neutral evidence for one exported video; technical checks are not approval. */
export interface VideoProductionEvidence {
  engine: 'hyperframes' | 'chatcut' | 'remotion' | 'other'
  engineVersion: string
  inputContentHash: string
  inputSourceRevision: number
  inputAssets: Array<{ assetId: string, sha256: string }>
  projectRef: string
  subtitleAssetId?: string
  verification: {
    durationMs: number
    hasAudio: boolean
    height: number
    sha256: string
    verifiedAt: string
    width: number
  }
}

/** An owner-authored review note pinned to exact media and a source revision. */
export interface CampaignReviewNote {
  assetId: string
  createdAt: string
  id: string
  previewId: string
  resolvedAt?: string
  sha256: string
  sourceRevision: number
  text: string
  timeMs: number
}

/** A manually observed platform snapshot; absent counters remain unknown. */
export interface PublicationMeasurement {
  clicks?: number
  completionRate?: number
  favorites?: number
  observedAt: string
  platform: PlatformId
  productionMinutes?: number
  publicationUrl: string
  recordedAt: string
  window: '24h' | '7d'
  views?: number
}

/** A review deadline derived from an actual publication, without a background scheduler. */
export interface PublicationReviewTask {
  dueAt: string
  measurement?: PublicationMeasurement
  platform: PlatformId
  publicationUrl: string
  status: 'upcoming' | 'due' | 'recorded'
  window: PublicationMeasurement['window']
}
