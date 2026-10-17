import type { RecordingCaptureSource } from './recording-capture-types'

export interface RecordingDenoiseReceipt {
  version: 1
  recipe: 'light-denoise-v1'
  processedAt: string
  recordingId: string
  recordedAt: string
  source: RecordingCaptureSource
  deviceLabel: string
  deviceId?: string
  original: {
    filename: string
    sha256: string
    mimeType: string
    sizeBytes: number
    durationMs: number
  }
  processed: {
    filename: string
    sha256: string
    mimeType: 'audio/wav'
    sizeBytes: number
    durationMs: number
  }
}

export interface RecordingDenoiseResult {
  blob: Blob
  receipt: RecordingDenoiseReceipt
}

export interface RecordingDenoisePreview extends RecordingDenoiseResult {
  audioUrl: string
  receiptUrl: string
  receiptFilename: string
}
