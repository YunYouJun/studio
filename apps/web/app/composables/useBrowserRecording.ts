import type { RecordingCaptureSnapshot, RecordingCaptureSource, RecordingPreview } from '../../shared/recording-capture-types'
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { BrowserAudioCapture } from '../utils/browser-audio-capture'
import { useRecordingLibrary } from './useRecordingLibrary'

export function useBrowserRecording(source: () => RecordingCaptureSource) {
  const snapshot = shallowRef<RecordingCaptureSnapshot>({ state: 'idle', devices: [], deviceId: '', deviceLabel: '' })
  const { recordings, restoring, cacheError, unsaved, captureCacheState, captureCacheMessage, recoveryAvailable, recoverInterrupted, beginCapture, appendChunk, endEmptyCapture, nextTakeNumber, add, save, markDownloadRequested, remove } = useRecordingLibrary(source)
  const error = shallowRef('')
  const elapsedMs = shallowRef(0)
  const level = shallowRef<number | undefined>()
  const supported = shallowRef(false)
  const starting = shallowRef(false)
  const busy = computed(() => starting.value || ['recording', 'paused', 'stopping'].includes(snapshot.value.state))
  const pending = computed(() => busy.value || unsaved.value)
  let capture: BrowserAudioCapture | undefined
  let context: AudioContext | undefined
  let meteredStream: MediaStream | undefined
  let interval: ReturnType<typeof setInterval> | undefined
  let disposed = false
  let startRequest = 0

  function clearMeter(): void {
    clearInterval(interval)
    interval = undefined
    void context?.close().catch(() => {})
    context = undefined
    meteredStream = undefined
    level.value = undefined
  }

  function meter(): void {
    const stream = capture?.currentStream
    if (!stream || meteredStream === stream)
      return
    clearMeter()
    try {
      context = new AudioContext()
      void context.resume().catch(() => {})
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      context.createMediaStreamSource(stream).connect(analyser)
      meteredStream = stream
      const samples = new Uint8Array(analyser.fftSize)
      interval = setInterval(() => {
        analyser.getByteTimeDomainData(samples)
        const rms = Math.sqrt(samples.reduce((sum, sample) => sum + ((sample - 128) / 128) ** 2, 0) / samples.length)
        level.value = Math.min(1, rms * 4)
        elapsedMs.value = capture?.durationMs ?? 0
      }, 100)
    }
    catch {
      clearMeter()
      // Recording does not depend on Web Audio metering support.
      interval = setInterval(() => {
        elapsedMs.value = capture?.durationMs ?? 0
      }, 100)
    }
  }

  onMounted(() => {
    supported.value = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
    if (!supported.value)
      return
    capture = new BrowserAudioCapture({
      getUserMedia: constraints => navigator.mediaDevices.getUserMedia(constraints),
      enumerateDevices: () => navigator.mediaDevices.enumerateDevices(),
      createRecorder: (stream, options) => new MediaRecorder(stream, options),
      isTypeSupported: type => MediaRecorder.isTypeSupported(type),
      now: () => performance.now(),
    }, {
      change: (next) => {
        snapshot.value = next
        if (next.state === 'idle')
          clearMeter()
        else if (next.state === 'ready')
          meter()
      },
      error: (message) => { error.value = message },
      complete: (recording) => {
        if (!disposed)
          elapsedMs.value = recording.durationMs
        add(recording)
      },
      chunk: appendChunk,
      empty: id => void endEmptyCapture(id),
    })
    window.addEventListener('beforeunload', preventLoss)
    navigator.mediaDevices.addEventListener?.('devicechange', refreshDevices)
    void refreshDevices()
  })

  function preventLoss(event: BeforeUnloadEvent): void {
    if (pending.value) {
      event.preventDefault()
      event.returnValue = ''
    }
  }

  async function connect(deviceId?: string): Promise<void> {
    if (starting.value)
      return
    error.value = ''
    await capture?.connect(deviceId)
  }

  function refreshDevices(): Promise<void> {
    return capture?.refreshDevices() ?? Promise.resolve()
  }

  async function start(source: RecordingCaptureSource): Promise<void> {
    if (!capture || starting.value || capture.current.state !== 'ready')
      return
    error.value = ''
    if (restoring.value) {
      error.value = '正在恢复本机录音，请稍候再开始。'
      return
    }
    starting.value = true
    const request = ++startRequest
    const id = crypto.randomUUID()
    const selectedSource = { ...source }
    try {
      selectedSource.takeNumber = await nextTakeNumber(selectedSource)
      await beginCapture(id)
      if (disposed || request !== startRequest)
        return
      elapsedMs.value = 0
      capture.start(selectedSource, id)
    }
    catch {
      error.value = '录音准备失败，请重试；已有录音仍保留。'
    }
    finally {
      starting.value = false
      if (disposed || request !== startRequest || snapshot.value.state !== 'recording')
        await endEmptyCapture(id)
    }
  }

  function download(url: string, filename: string): void {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.append(anchor)
    try {
      anchor.click()
    }
    finally {
      anchor.remove()
    }
  }

  function downloadAudio(recording: RecordingPreview): void {
    // The user's real download link performs the browser action; this tracks only the request.
    markDownloadRequested(recording)
  }

  async function downloadSource(recording: RecordingPreview): Promise<void> {
    try {
      const digest = await crypto.subtle.digest('SHA-256', await recording.blob.arrayBuffer())
      const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
      const receipt = { version: 1, filename: recording.filename, sha256, sizeBytes: recording.blob.size, mimeType: recording.mimeType, durationMs: recording.durationMs, recordedAt: recording.recordedAt, deviceLabel: recording.deviceLabel, deviceId: recording.deviceId, source: recording.source, recovered: recording.recovered }
      const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }))
      download(url, `${recording.filename}.source.json`)
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    }
    catch {
      error.value = '来源记录生成失败，录音仍可下载。请重试下载来源记录。'
    }
  }

  onBeforeUnmount(() => {
    disposed = true
    ++startRequest
    window.removeEventListener('beforeunload', preventLoss)
    navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices)
    capture?.dispose()
    clearMeter()
  })

  return {
    snapshot,
    recordings,
    restoring,
    cacheError,
    error,
    elapsedMs,
    level,
    supported,
    starting,
    captureCacheState,
    captureCacheMessage,
    recoveryAvailable,
    recoverInterrupted,
    busy,
    pending,
    connect,
    refreshDevices,
    start,
    pause: () => capture?.pause(),
    resume: () => capture?.resume(),
    stop: () => {
      ++startRequest
      capture?.stop()
    },
    disconnect: () => {
      ++startRequest
      capture?.disconnect()
    },
    downloadAudio,
    downloadSource,
    saveToCache: save,
    removeRecording: remove,
  }
}
