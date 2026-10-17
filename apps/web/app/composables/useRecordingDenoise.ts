import type { RecordingPreview } from '../../shared/recording-capture-types'
import type { RecordingDenoisePreview } from '../../shared/recording-denoise-types'
import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { denoiseRecording } from '../utils/recording-denoise-client'

export function useRecordingDenoise(recording: () => RecordingPreview) {
  const processing = shallowRef(false)
  const error = shallowRef('')
  const result = shallowRef<RecordingDenoisePreview>()
  let controller: AbortController | undefined
  let request = 0
  let disposed = false

  function clearResult(): void {
    if (result.value) {
      URL.revokeObjectURL(result.value.audioUrl)
      URL.revokeObjectURL(result.value.receiptUrl)
      result.value = undefined
    }
  }

  function reset(): void {
    request += 1
    controller?.abort()
    controller = undefined
    processing.value = false
    error.value = ''
    clearResult()
  }

  function preventLoss(event: BeforeUnloadEvent): void {
    if (processing.value) {
      event.preventDefault()
      event.returnValue = ''
    }
  }

  async function generate(): Promise<void> {
    if (processing.value || disposed)
      return
    const current = ++request
    const original = recording()
    const snapshot = { ...original, source: { ...original.source } }
    controller = new AbortController()
    const signal = controller.signal
    processing.value = true
    error.value = ''
    try {
      const processed = await denoiseRecording(snapshot, signal)
      if (current !== request || disposed || signal.aborted)
        return
      const audioUrl = URL.createObjectURL(processed.blob)
      let receiptUrl: string
      try {
        receiptUrl = URL.createObjectURL(new Blob([JSON.stringify(processed.receipt, null, 2)], { type: 'application/json' }))
      }
      catch (cause) {
        URL.revokeObjectURL(audioUrl)
        throw cause
      }
      clearResult()
      result.value = { ...processed, audioUrl, receiptUrl, receiptFilename: processed.receipt.processed.filename.replace(/\.wav$/u, '.processing.json') }
    }
    catch (cause) {
      if (current === request && !disposed && !signal.aborted)
        error.value = cause instanceof Error ? cause.message : '生成轻度降噪版失败，请重试。'
    }
    finally {
      if (current === request) {
        processing.value = false
        controller = undefined
      }
    }
  }

  watch(processing, (pending) => {
    if (typeof window === 'undefined')
      return
    if (pending)
      window.addEventListener('beforeunload', preventLoss)
    else
      window.removeEventListener('beforeunload', preventLoss)
  }, { flush: 'sync' })
  watch([
    () => recording().blob,
    () => JSON.stringify([recording().id, recording().filename, recording().mimeType, recording().durationMs, recording().recordedAt, recording().deviceId, recording().deviceLabel, recording().source]),
  ], reset, { flush: 'sync' })
  onBeforeUnmount(() => {
    disposed = true
    reset()
    if (typeof window !== 'undefined')
      window.removeEventListener('beforeunload', preventLoss)
  })

  return { processing, error, result, generate }
}
