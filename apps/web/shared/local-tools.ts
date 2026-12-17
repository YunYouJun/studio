/**
 * Shared contracts for local Studio operational tools (Video QA / stillness and
 * cross-device Google Drive sync). Zero runtime dependencies.
 */

import type { PortraitMediaItem } from './portrait-preview'

export type StillnessStatus = '通过' | '未通过'

export interface StillnessCutItem {
  keptPct: number
  registered: boolean
  t: number
}

export interface StillnessRunItem {
  duration: number
  end: number
  start: number
}

export interface StillnessCompositionSummary {
  holdShare: number
  holds: StillnessRunItem[]
  longestHoldSec: number
}

export interface StillnessReportSummary {
  composition: StillnessCompositionSummary | null
  createdAtMs: number
  cuts: StillnessCutItem[]
  duration: number
  id: string
  longestSec: number
  pngUrl?: string
  ratio: number
  reasons: string[]
  relDir: string
  review: string[]
  stillRuns: StillnessRunItem[]
  status: StillnessStatus
  svgUrl?: string
  videoLabel: string
  videoRelPath: string
}

export interface StillnessWorkspaceSnapshot {
  reports: StillnessReportSummary[]
  videos: PortraitMediaItem[]
}

export interface StillnessRunRequest {
  cut?: string
  reading?: string
  videoPath: string
}

export type SyncTargetName = 'control' | 'assets' | 'models' | 'references'
export type SyncCommandName = 'status' | 'push' | 'pull'

export interface SyncTargetSummary {
  conflicts?: string[]
  changes: Array<{ label: string, paths: string[] }>
  downloaded?: number
  dryRun?: boolean
  missingLocal: number
  modifiedLocal: number
  newLocal: number
  overwritten?: number
  skipped?: number
  target: SyncTargetName
  unchanged: number
  updated?: number
  uploaded?: number
}

export interface SyncRunResult {
  available: boolean
  command: SyncCommandName
  dryRun: boolean
  error?: string
  hasConflicts: boolean
  items: SyncTargetSummary[]
  targets: SyncTargetName[]
}

export interface SyncRunRequest {
  command: Exclude<SyncCommandName, 'status'>
  dryRun?: boolean
  targets: SyncTargetName[]
}
