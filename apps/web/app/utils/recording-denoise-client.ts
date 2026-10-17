import type { RecordingPreview } from '../../shared/recording-capture-types'
import type { RecordingDenoiseResult } from '../../shared/recording-denoise-types'
import { RECORDING_DENOISE_HEADERS, RECORDING_DENOISE_MAX_BYTES, RECORDING_DENOISE_MAX_DURATION_MS, RECORDING_DENOISE_RECIPE } from '../../shared/recording-audio-processing'

async function sha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function headerHash(response: Response, name: string): string {
  const hash = response.headers.get(name)?.toLowerCase() ?? ''
  if (!/^[a-f\d]{64}$/u.test(hash))
    throw new Error('处理记录中的文件校验信息无效，请重试。')
  return hash
}

export async function denoiseRecording(recording: RecordingPreview, signal: AbortSignal): Promise<RecordingDenoiseResult> {
  const origin = new URL(window.location.origin)
  if (!['http:', 'https:'].includes(origin.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))
    throw new Error('请在本机 Studio 页面使用轻度降噪。')
  if (!recording.blob.size || recording.blob.size > RECORDING_DENOISE_MAX_BYTES)
    throw new Error('请选择不超过 32 MiB 的有效录音。')
  if (!Number.isFinite(recording.durationMs) || recording.durationMs <= 0 || recording.durationMs > RECORDING_DENOISE_MAX_DURATION_MS)
    throw new Error('轻度降噪支持 10 分钟以内的录音，请先按段录制。')
  const source = { ...recording.source }
  const originalHash = await sha256(recording.blob)
  signal.throwIfAborted()
  const response = await fetch(new URL('/api/local-codex/recordings/denoise', origin), {
    method: 'POST',
    headers: { 'Content-Type': recording.mimeType || recording.blob.type || 'application/octet-stream' },
    body: recording.blob,
    signal,
    credentials: 'same-origin',
    redirect: 'error',
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => undefined) as { message?: unknown, statusMessage?: unknown } | undefined
    const detailMessage = detail?.message ?? detail?.statusMessage
    const message = typeof detailMessage === 'string' && detailMessage.length <= 240 ? detailMessage : '请稍后重试。'
    throw new Error(`本地降噪失败（${response.status}）。${message}`)
  }
  if (response.headers.get(RECORDING_DENOISE_HEADERS.recipe) !== RECORDING_DENOISE_RECIPE)
    throw new Error('处理方式与轻度降噪不一致，请重试。')
  if (response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'audio/wav')
    throw new Error('未收到有效的降噪 WAV，请重试。')
  const durationMs = Number(response.headers.get(RECORDING_DENOISE_HEADERS.durationMs))
  if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs > RECORDING_DENOISE_MAX_DURATION_MS)
    throw new Error('降噪结果的时长信息无效，请重试。')
  if (headerHash(response, RECORDING_DENOISE_HEADERS.originalSha256) !== originalHash)
    throw new Error('降噪结果与当前原音不匹配，请重试。')
  const expectedProcessedHash = headerHash(response, RECORDING_DENOISE_HEADERS.processedSha256)
  const blob = await response.blob()
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  if (blob.size <= 12 || String.fromCharCode(...header.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...header.slice(8, 12)) !== 'WAVE')
    throw new Error('降噪结果不是有效的 WAV 文件，请重试。')
  const processedHash = await sha256(blob)
  if (processedHash !== expectedProcessedHash)
    throw new Error('降噪文件校验失败，请重试。')
  signal.throwIfAborted()
  const filename = `${recording.filename.replace(/\.[^./]+$/u, '')}-denoised.wav`
  return {
    blob,
    receipt: {
      version: 1,
      recipe: RECORDING_DENOISE_RECIPE,
      processedAt: new Date().toISOString(),
      recordingId: recording.id,
      recordedAt: recording.recordedAt,
      source,
      deviceId: recording.deviceId,
      deviceLabel: recording.deviceLabel,
      original: { filename: recording.filename, sha256: originalHash, mimeType: recording.mimeType, sizeBytes: recording.blob.size, durationMs: recording.durationMs },
      processed: { filename, sha256: processedHash, mimeType: 'audio/wav', sizeBytes: blob.size, durationMs },
    },
  }
}
