/**
 * Shared contracts for the local MLX Voiceover Workbench (/tools/voiceover).
 * Strictly decoupled from Python via `tools/voiceover/run.py` CLI and JSON.
 */

export type VoiceoverBackend = 'breeze-mlx' | 'mock'
export type VoiceoverCommand = 'validate' | 'check' | 'build'

export interface VoiceoverProjectSummary {
  clipCount: number
  hasManifest: boolean
  label: string
  mtimeMs: number
  projectDir: string
  specPath: string
}

export interface VoiceoverClipSpecItem {
  captionPairs: Array<[string, string]>
  id: string
  instruct?: string
  preset?: string
  scene?: string
  seeds: number[]
  segments: string[]
  ttsText: string
}

export interface VoiceoverManifestClipSummary {
  audioUrl?: string
  candidates: Array<{ audioUrl: string, chosen: boolean, cushion: boolean, seed: number, segment: number }>
  charPerSec?: number
  cueCount: number
  duration: number
  hasSegmentTails: boolean
  id: string
  lipFrameCount: number
  sha256?: string
  wavPath: string
}

export interface VoiceoverClipRow {
  manifest: VoiceoverManifestClipSummary | null
  spec: VoiceoverClipSpecItem
}

export interface VoiceoverProjectDetail {
  avgCharsPerSec?: number
  backend?: string
  clips: VoiceoverClipRow[]
  generatedAt?: string
  hasManifest: boolean
  label: string
  manifestPath?: string
  manifestUrl?: string
  srtUrl?: string
  stale: boolean
  specPath: string
  totalVoiceDuration?: number
  version: number
  voiceAnchor?: string
}

export interface VoiceoverProjectsResponse {
  projects: VoiceoverProjectSummary[]
  runnerAvailable: boolean
}

export interface VoiceoverRunRequest {
  autoHeal?: boolean
  backend?: VoiceoverBackend
  command: VoiceoverCommand
  onlyIds?: string[]
  specPath: string
}

export interface VoiceoverRunResult {
  command: VoiceoverCommand
  durationMs: number
  exitCode: number
  ok: boolean
  project: VoiceoverProjectDetail | null
  stderr: string
  stdout: string
  violations?: Array<{ clipId: string, gate: string, message: string }>
}
