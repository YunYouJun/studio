import type { RecordingPreview } from '../../shared/recording-capture-types'
import type { RecordingDenoiseResult } from '../../shared/recording-denoise-types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, defineComponent, shallowRef } from 'vue'
import { denoiseRecording } from '../utils/recording-denoise-client'
import { useRecordingDenoise } from './useRecordingDenoise'

vi.mock('../utils/recording-denoise-client', () => ({ denoiseRecording: vi.fn() }))

const renderer = createRenderer<object, object>({
  patchProp: () => {},
  insert: () => {},
  remove: () => {},
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  setText: () => {},
  setElementText: () => {},
  parentNode: () => null,
  nextSibling: () => null,
})
const cleanups: (() => void)[] = []
let events: EventTarget

function recording(): RecordingPreview {
  return { id: 'take-1', blob: new Blob(['original']), mimeType: 'audio/webm', durationMs: 2000, recordedAt: '2026-10-07T10:00:00.000Z', source: { label: '当前稿件', revision: 12, contentHash: 'current-script' }, deviceLabel: '外接麦克风', filename: 'take.webm', url: 'blob:original', cacheState: 'saved', audioDownloadRequested: false }
}

function processed(): RecordingDenoiseResult {
  return {
    blob: new Blob(['processed']),
    receipt: {
      version: 1,
      recipe: 'light-denoise-v1',
      processedAt: '2026-10-07T10:02:00.000Z',
      recordingId: 'take-1',
      recordedAt: '2026-10-07T10:00:00.000Z',
      source: { label: '当前稿件', revision: 12, contentHash: 'current-script' },
      deviceLabel: '外接麦克风',
      original: { filename: 'take.webm', sha256: 'original-hash', mimeType: 'audio/webm', sizeBytes: 8, durationMs: 2000 },
      processed: { filename: 'take-denoised.wav', sha256: 'processed-hash', mimeType: 'audio/wav', sizeBytes: 9, durationMs: 2000 },
    },
  }
}

function mount() {
  const input = shallowRef(recording())
  let denoise!: ReturnType<typeof useRecordingDenoise>
  const app = renderer.createApp(defineComponent({
    setup() {
      denoise = useRecordingDenoise(() => input.value)
      return () => null
    },
  }))
  app.mount({})
  let mounted = true
  const unmount = () => {
    if (mounted) {
      mounted = false
      app.unmount()
    }
  }
  cleanups.push(unmount)
  return { input, denoise, unmount }
}

function navigationBlocked(): boolean {
  const event = new Event('beforeunload', { cancelable: true })
  events.dispatchEvent(event)
  return event.defaultPrevented
}

beforeEach(() => {
  events = new EventTarget()
  vi.stubGlobal('window', events)
  let nextUrl = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:derived-${++nextUrl}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.mocked(denoiseRecording).mockReset()
})
afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('recording denoise lifecycle', () => {
  it('protects an in-flight operation and exposes separate audio and receipt downloads', async () => {
    let resolve!: (result: RecordingDenoiseResult) => void
    vi.mocked(denoiseRecording).mockReturnValue(new Promise((done) => {
      resolve = done
    }))
    const { input, denoise } = mount()
    const original = input.value.blob
    const pending = denoise.generate()
    expect(denoise.processing.value).toBe(true)
    expect(navigationBlocked()).toBe(true)
    resolve(processed())
    await pending
    expect(denoise.result.value).toMatchObject({ audioUrl: 'blob:derived-1', receiptUrl: 'blob:derived-2', receiptFilename: 'take-denoised.processing.json' })
    expect(input.value.blob).toBe(original)
    expect(denoise.processing.value).toBe(false)
    expect(navigationBlocked()).toBe(false)
    const receiptBlob = vi.mocked(URL.createObjectURL).mock.calls[1]![0] as Blob
    expect(JSON.parse(await receiptBlob.text()).source.contentHash).toBe('current-script')
  })

  it('aborts changed source input and discards a late response from the previous recording', async () => {
    let resolve!: (result: RecordingDenoiseResult) => void
    vi.mocked(denoiseRecording).mockReturnValue(new Promise((done) => {
      resolve = done
    }))
    const { input, denoise } = mount()
    const pending = denoise.generate()
    const signal = vi.mocked(denoiseRecording).mock.calls[0]![1]
    input.value = { ...input.value, source: { ...input.value.source, contentHash: 'new-script' } }
    expect(signal.aborted).toBe(true)
    expect(denoise.processing.value).toBe(false)
    resolve(processed())
    await pending
    expect(denoise.result.value).toBeUndefined()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(navigationBlocked()).toBe(false)
  })

  it('revokes derived URLs if the underlying original blob changes', async () => {
    vi.mocked(denoiseRecording).mockResolvedValue(processed())
    const { input, denoise } = mount()
    await denoise.generate()
    input.value = { ...input.value, blob: new Blob(['different original']) }
    expect(denoise.result.value).toBeUndefined()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:derived-1')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:derived-2')
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:original')
  })

  it('aborts on unmount and does not create URLs or navigation warnings after disposal', async () => {
    let resolve!: (result: RecordingDenoiseResult) => void
    vi.mocked(denoiseRecording).mockReturnValue(new Promise((done) => {
      resolve = done
    }))
    const { denoise, unmount } = mount()
    const pending = denoise.generate()
    const signal = vi.mocked(denoiseRecording).mock.calls[0]![1]
    unmount()
    expect(signal.aborted).toBe(true)
    resolve(processed())
    await pending
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(navigationBlocked()).toBe(false)
  })

  it('keeps the original on failure and allows retry without duplicating a pending request', async () => {
    vi.mocked(denoiseRecording).mockRejectedValueOnce(new Error('文件校验失败，请重试。')).mockResolvedValue(processed())
    const { input, denoise } = mount()
    const original = input.value.blob
    const first = denoise.generate()
    await denoise.generate()
    expect(denoiseRecording).toHaveBeenCalledOnce()
    await first
    expect(denoise.error.value).toContain('文件校验失败')
    expect(input.value.blob).toBe(original)
    expect(navigationBlocked()).toBe(false)
    await denoise.generate()
    expect(denoise.error.value).toBe('')
    expect(denoise.result.value).toBeDefined()
  })

  it('preserves the derived result across unrelated cache and download status changes', async () => {
    vi.mocked(denoiseRecording).mockResolvedValue(processed())
    const { input, denoise } = mount()
    await denoise.generate()
    const result = denoise.result.value
    input.value = { ...input.value, cacheState: 'saving', audioDownloadRequested: true }
    expect(denoise.result.value).toBe(result)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  })
})
