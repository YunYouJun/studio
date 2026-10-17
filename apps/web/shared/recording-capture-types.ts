export type RecordingCaptureState = 'idle' | 'connecting' | 'ready' | 'recording' | 'paused' | 'stopping'

export interface RecordingCaptureSource {
  label: string
  revision: string | number
  contentHash: string
  sourceUrl?: string
  artifactRef?: string
  role?: string
  campaignId?: string
  segmentId?: string
  segmentTitle?: string
  takeNumber?: number
  /** A microphone test recording; this does not approve or adopt script content. */
  purpose?: 'test'
}

export interface RecordingCaptureSnapshot {
  state: RecordingCaptureState
  devices: { label: string, value: string }[]
  deviceId: string
  deviceLabel: string
  devicesState?: 'unknown' | 'refreshing' | 'ready' | 'error'
  devicesError?: string
  purpose?: 'test'
}

export interface RecordingCaptureSession {
  id: string
  mimeType: string
  durationMs: number
  recordedAt: string
  deviceLabel: string
  deviceId?: string
  source: RecordingCaptureSource
}

export interface RecordingCaptureChunk extends RecordingCaptureSession {
  index: number
  blob: Blob
}

export interface CapturedRecording extends RecordingCaptureSession {
  blob: Blob
  recovered?: boolean
}

export type RecordingCaptureCacheState = 'idle' | 'saving' | 'saved' | 'failed' | 'unavailable'

export interface RecordingCapturePlatform {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>
  enumerateDevices: () => Promise<MediaDeviceInfo[]>
  createRecorder: (stream: MediaStream, options?: MediaRecorderOptions) => MediaRecorder
  isTypeSupported: (mimeType: string) => boolean
  now: () => number
}

export interface RecordingCaptureCallbacks {
  change: (snapshot: RecordingCaptureSnapshot) => void
  complete: (recording: CapturedRecording) => void
  error: (message: string) => void
  chunk?: (chunk: RecordingCaptureChunk) => void
  empty?: (sessionId: string) => void
}

export interface CachedRecording extends CapturedRecording {
  filename: string
  audioDownloadRequested: boolean
}

export interface RecordingPreview extends CachedRecording {
  url: string
  cacheState: 'saving' | 'saved' | 'failed'
}
