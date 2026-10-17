import type { Ref } from 'vue'
import type { RecordingCaptureSnapshot } from './recording-capture-types'

export type TeleprompterState = 'ready' | 'countdown' | 'starting' | 'running' | 'paused' | 'ended'

export interface RecordingTransportCapture {
  snapshot: RecordingCaptureSnapshot
  starting: boolean
  start: (purpose?: 'test') => Promise<void>
  pause: () => void
  resume: () => void
  stop: () => void
}

export interface RecordingTransportPrompter {
  state: Ref<TeleprompterState>
  progress: Readonly<Ref<number>>
  playLabel: Readonly<Ref<string>>
  start: (beforeRun?: () => boolean | Promise<boolean>) => void
  run: () => void
  stop: (next?: TeleprompterState) => void
  reset: () => void
  toggle: () => void
}
