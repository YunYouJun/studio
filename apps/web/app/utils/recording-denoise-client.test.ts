import type { RecordingPreview } from '../../shared/recording-capture-types'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RECORDING_DENOISE_HEADERS, RECORDING_DENOISE_MAX_BYTES } from '../../shared/recording-audio-processing'
import { denoiseRecording } from './recording-denoise-client'

function recording(): RecordingPreview {
  return { id: 'take-1', blob: new Blob(['original audio'], { type: 'audio/webm' }), mimeType: 'audio/webm', durationMs: 2000, recordedAt: '2026-10-07T10:00:00.000Z', source: { label: '当前稿件', revision: 12, contentHash: 'script-sha', role: 'author', segmentId: 'one', purpose: 'test' }, deviceId: 'mic-1', deviceLabel: '外接麦克风', filename: 'take.webm', url: 'blob:original', cacheState: 'saved', audioDownloadRequested: false }
}

async function hash(blob: Blob): Promise<string> {
  return createHash('sha256').update(new Uint8Array(await blob.arrayBuffer())).digest('hex')
}

async function response(original: RecordingPreview, overrides: Record<string, string> = {}, output = new Blob(['RIFF', new Uint8Array(4), 'WAVEfmt ', new Uint8Array(32)], { type: 'audio/wav' })): Promise<Response> {
  return new Response(output, {
    headers: {
      'content-type': 'audio/wav',
      [RECORDING_DENOISE_HEADERS.originalSha256]: await hash(original.blob),
      [RECORDING_DENOISE_HEADERS.processedSha256]: await hash(output),
      [RECORDING_DENOISE_HEADERS.recipe]: 'light-denoise-v1',
      [RECORDING_DENOISE_HEADERS.durationMs]: '2000',
      ...overrides,
    },
  })
}

beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } })
})
afterEach(() => vi.unstubAllGlobals())

describe('local recording denoise client', () => {
  it('checks both audio hashes and records an immutable source snapshot', async () => {
    const original = recording()
    const fetch = vi.fn().mockResolvedValue(await response(original))
    vi.stubGlobal('fetch', fetch)
    const result = await denoiseRecording(original, new AbortController().signal)
    expect(fetch).toHaveBeenCalledOnce()
    const [url, request] = fetch.mock.calls[0]!
    expect(url.href).toBe('http://localhost:3000/api/local-codex/recordings/denoise')
    expect(request).toMatchObject({ method: 'POST', body: original.blob, redirect: 'error', credentials: 'same-origin' })
    expect(result.receipt.original.sha256).toBe(await hash(original.blob))
    expect(result.receipt.processed.sha256).toBe(await hash(result.blob))
    expect(result.receipt.processed.filename).toBe('take-denoised.wav')
    expect(result.receipt).toMatchObject({ recordingId: 'take-1', recipe: 'light-denoise-v1', source: { contentHash: 'script-sha', purpose: 'test' } })
    original.source.contentHash = 'new-script'
    expect(result.receipt.source.contentHash).toBe('script-sha')
    expect(await original.blob.text()).toBe('original audio')
  })

  it.each(['https://studio.example.com', 'https://localhost.example.com'])('never sends audio from a non-local origin %s', async (origin) => {
    vi.stubGlobal('window', { location: { origin } })
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(denoiseRecording(recording(), new AbortController().signal)).rejects.toThrow('本机 Studio')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects inputs larger than 32 MiB before reading or uploading them', async () => {
    const original = recording()
    Object.defineProperty(original.blob, 'size', { value: RECORDING_DENOISE_MAX_BYTES + 1 })
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(denoiseRecording(original, new AbortController().signal)).rejects.toThrow('32 MiB')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([0, -1, Number.NaN, 600001])('rejects invalid or oversized input duration %s', async (durationMs) => {
    const original = { ...recording(), durationMs }
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(denoiseRecording(original, new AbortController().signal)).rejects.toThrow('10 分钟')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    [RECORDING_DENOISE_HEADERS.originalSha256, '0'.repeat(64), '当前原音不匹配'],
    [RECORDING_DENOISE_HEADERS.processedSha256, '0'.repeat(64), '文件校验失败'],
    [RECORDING_DENOISE_HEADERS.originalSha256, 'invalid', '校验信息无效'],
    [RECORDING_DENOISE_HEADERS.recipe, 'other-recipe', '处理方式'],
    [RECORDING_DENOISE_HEADERS.durationMs, 'Infinity', '时长信息无效'],
    [RECORDING_DENOISE_HEADERS.durationMs, '600001', '时长信息无效'],
    ['content-type', 'application/json', '有效的降噪 WAV'],
  ])('rejects mismatched response metadata %s', async (header, value, message) => {
    const original = recording()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(await response(original, { [header]: value })))
    await expect(denoiseRecording(original, new AbortController().signal)).rejects.toThrow(message)
  })

  it('rejects a non-WAV body even when its header hash matches', async () => {
    const original = recording()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(await response(original, {}, new Blob(['this is not a wav file']))))
    await expect(denoiseRecording(original, new AbortController().signal)).rejects.toThrow('不是有效的 WAV')
  })

  it('does not upload an already canceled request', async () => {
    const controller = new AbortController()
    controller.abort()
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(denoiseRecording(recording(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('shows the local server error message so the user can retry meaningfully', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ message: '本机音频工具暂不可用。' }, { status: 503 })))
    await expect(denoiseRecording(recording(), new AbortController().signal)).rejects.toThrow('本机音频工具暂不可用')
  })
})
