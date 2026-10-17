import type { CapturedRecording, RecordingCaptureChunk, RecordingCaptureSource } from '../../shared/recording-capture-types'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, defineComponent } from 'vue'
import { BrowserRecordingCache } from '../utils/browser-recording-cache'
import { useRecordingLibrary } from './useRecordingLibrary'

// Mount Vue lifecycle hooks without depending on a DOM or acquiring a microphone.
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
const source: RecordingCaptureSource = { label: 'Test script', revision: 687, contentHash: 'original-hash', sourceUrl: 'https://example.test/script', role: 'author' }

function mount(factory?: IDBFactory, locks?: LockManager) {
  vi.stubGlobal('window', { indexedDB: factory })
  vi.stubGlobal('navigator', { locks })
  let library!: ReturnType<typeof useRecordingLibrary>
  const app = renderer.createApp(defineComponent({
    setup() {
      library = useRecordingLibrary(() => source)
      return () => null
    },
  }))
  app.mount({})
  cleanups.push(() => app.unmount())
  return library
}

function fakeLocks(): LockManager {
  const held = new Set<string>()
  return {
    async request(name: string, optionsOrCallback: LockOptions | LockGrantedCallback<unknown>, callback?: LockGrantedCallback<unknown>) {
      const handler = typeof optionsOrCallback === 'function' ? optionsOrCallback : callback!
      if (held.has(name))
        return handler(null)
      held.add(name)
      try {
        return await handler({ name, mode: 'exclusive' } as Lock)
      }
      finally { held.delete(name) }
    },
  } as LockManager
}

function chunk(id: string, index = 0): RecordingCaptureChunk {
  return { ...take(), id, index, durationMs: (index + 1) * 1000, blob: new Blob([`chunk-${index}`]) }
}

function take(): CapturedRecording {
  return { id: crypto.randomUUID(), blob: new Blob(['synthetic audio'], { type: 'audio/webm' }), mimeType: 'audio/webm', durationMs: 3000, recordedAt: new Date().toISOString(), deviceLabel: 'Synthetic', source: { ...source } }
}

afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('recording recovery library', () => {
  it('skips another active tab, then automatically restores its interrupted journal once the lock is released', async () => {
    const factory = new IDBFactory()
    const manager = fakeLocks()
    const first = mount(factory, manager)
    await first.beginCapture('active')
    first.appendChunk(chunk('active'))
    await vi.waitFor(() => expect(first.captureCacheState.value).toBe('saved'))
    const second = mount(factory, manager)
    await vi.waitFor(() => expect(second.restoring.value).toBe(false))
    expect(second.recordings.value).toHaveLength(0)
    expect(await new BrowserRecordingCache(factory).loadDrafts(source)).toHaveLength(1)
    await first.endEmptyCapture('active')
    const reloaded = mount(factory, manager)
    await vi.waitFor(() => expect(reloaded.recordings.value).toHaveLength(1))
    expect(reloaded.recordings.value[0]).toMatchObject({ id: 'active', recovered: true, cacheState: 'saved' })
    expect(await new BrowserRecordingCache(factory).loadDrafts(source)).toHaveLength(0)
  })

  it('requires explicit recovery without Web Locks and keeps the journal intact', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    await cache.appendChunk(chunk('unlocked'))
    const library = mount(factory)
    await vi.waitFor(() => expect(library.restoring.value).toBe(false))
    expect(library.recoveryAvailable.value).toBe(true)
    expect(library.recordings.value).toHaveLength(0)
    await library.recoverInterrupted()
    expect(library.recordings.value[0]).toMatchObject({ id: 'unlocked', recovered: true })
    expect(await cache.loadDrafts(source)).toHaveLength(1)
    await library.recoverInterrupted()
    expect(library.recordings.value).toHaveLength(1)
  })

  it('recovers cache-write failures by committing the full in-memory take and avoids duplicates', async () => {
    const factory = new IDBFactory()
    const library = mount(factory, fakeLocks())
    await library.beginCapture('failed-chunk')
    const append = vi.spyOn(BrowserRecordingCache.prototype, 'appendChunk').mockRejectedValueOnce(new Error('Quota'))
    library.appendChunk(chunk('failed-chunk'))
    await vi.waitFor(() => expect(library.captureCacheState.value).toBe('failed'))
    library.appendChunk(chunk('failed-chunk', 1))
    await vi.waitFor(() => expect(append).toHaveBeenCalledTimes(2))
    expect(library.captureCacheState.value).toBe('failed')
    const original = { ...take(), id: 'failed-chunk', blob: new Blob(['full-original']) }
    library.add(original)
    await vi.waitFor(() => expect(library.recordings.value[0]?.cacheState).toBe('saved'))
    expect(library.captureCacheState.value).toBe('saved')
    const cache = new BrowserRecordingCache(factory)
    expect(await cache.loadDrafts(source)).toHaveLength(0)
    const saved = await cache.load(source)
    expect(saved).toHaveLength(1)
    expect(await saved[0]!.blob.text()).toBe('full-original')
    append.mockRestore()
  })

  it('keeps the full in-memory original and partial journal if final saving fails, then retries safely', async () => {
    const factory = new IDBFactory()
    const library = mount(factory, fakeLocks())
    await library.beginCapture('failed-final')
    library.appendChunk(chunk('failed-final'))
    await vi.waitFor(() => expect(library.captureCacheState.value).toBe('saved'))
    vi.spyOn(BrowserRecordingCache.prototype, 'save').mockRejectedValueOnce(new Error('Quota'))
    library.add({ ...take(), id: 'failed-final', blob: new Blob(['complete-in-memory']) })
    await vi.waitFor(() => expect(library.recordings.value[0]?.cacheState).toBe('failed'))
    expect(library.unsaved.value).toBe(true)
    expect(await library.recordings.value[0]!.blob.text()).toBe('complete-in-memory')
    const cache = new BrowserRecordingCache(factory)
    expect(await cache.loadDrafts(source)).toHaveLength(1)
    await library.save(library.recordings.value[0]!)
    expect(library.recordings.value[0]?.cacheState).toBe('saved')
    expect(await cache.loadDrafts(source)).toHaveLength(0)
    expect(await (await cache.load(source))[0]?.blob.text()).toBe('complete-in-memory')
  })

  it('persists a final recorder callback that arrives after component teardown', async () => {
    const factory = new IDBFactory()
    const library = mount(factory)
    const recording = take()
    cleanups.pop()!()
    library.add(recording)
    const cache = new BrowserRecordingCache(factory)
    await vi.waitFor(async () => expect(await cache.load(source)).toHaveLength(1))
    expect(await (await cache.load(source))[0]?.blob.text()).toBe('synthetic audio')
    expect(library.recordings.value).toHaveLength(0)
  })

  it('allocates the next take within the frozen version, role and segment', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    const selectedSource = { ...source, segmentId: 'opening' }
    const library = mount(factory)
    library.add({ ...take(), source: { ...selectedSource, takeNumber: 2 } })
    library.add({ ...take(), source: { ...selectedSource, segmentId: 'ending', takeNumber: 9 } })
    library.add({ ...take(), source: { ...selectedSource, revision: 688, takeNumber: 8 } })
    await vi.waitFor(() => expect(library.unsaved.value).toBe(false))
    await cache.appendChunk({ ...chunk('another-tab'), source: { ...selectedSource, takeNumber: 3 } })
    expect(await library.nextTakeNumber(selectedSource)).toBe(4)
    expect(await library.nextTakeNumber({ ...selectedSource, role: 'xiaoyun' })).toBe(1)
    expect(library.recordings.value[0]?.filename).toContain('take02')
  })

  it('numbers device tests separately from normal and legacy takes across saves and recovery', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    const selectedSource = { ...source, segmentId: 'opening' }
    const testSource = { ...selectedSource, purpose: 'test' as const }
    const library = mount(factory)
    library.add({ ...take(), source: { ...selectedSource, takeNumber: 2 } })
    library.add({ ...take(), source: { ...testSource, takeNumber: 5 } })
    await vi.waitFor(() => expect(library.unsaved.value).toBe(false))
    await cache.appendChunk({ ...chunk('test-interrupted'), source: { ...testSource, takeNumber: 6 } })
    expect(await library.nextTakeNumber(selectedSource)).toBe(3)
    expect(await library.nextTakeNumber(testSource)).toBe(7)
    await cache.appendChunk({ ...chunk('normal-interrupted'), source: { ...selectedSource, takeNumber: 3 } })
    const reloaded = mount(factory, fakeLocks())
    await vi.waitFor(() => expect(reloaded.restoring.value).toBe(false))
    expect(await reloaded.nextTakeNumber(selectedSource)).toBe(4)
    expect(await reloaded.nextTakeNumber(testSource)).toBe(7)
    expect(reloaded.recordings.value.find(item => item.id === 'test-interrupted')).toMatchObject({
      filename: expect.stringMatching(/^studio-test-author-/u),
      recovered: true,
      source: { purpose: 'test', takeNumber: 6 },
    })
    expect(reloaded.recordings.value.find(item => item.id === 'normal-interrupted')?.source.purpose).toBeUndefined()
  })
  it('keeps uncached audio protected even after a download click', async () => {
    const library = mount()
    library.add(take())
    await vi.waitFor(() => expect(library.recordings.value[0]?.cacheState).toBe('failed'))
    library.markDownloadRequested(library.recordings.value[0]!)
    await vi.waitFor(() => expect(library.recordings.value[0]?.cacheState).toBe('failed'))
    expect(library.recordings.value[0]?.audioDownloadRequested).toBe(true)
    expect(library.unsaved.value).toBe(true)
  })

  it('releases the navigation warning only after the take is recoverable', async () => {
    const factory = new IDBFactory()
    const library = mount(factory)
    const recording = take()
    library.add(recording)
    expect(library.unsaved.value).toBe(true)
    await vi.waitFor(() => expect(library.recordings.value[0]?.cacheState).toBe('saved'))
    expect(library.unsaved.value).toBe(false)
    const [restored] = await new BrowserRecordingCache(factory).load(source)
    expect(await restored!.blob.text()).toBe('synthetic audio')
    expect(restored!.source).toEqual(recording.source)
  })

  it('persists a download requested while the initial cache save is pending', async () => {
    const factory = new IDBFactory()
    const library = mount(factory)
    library.add(take())
    library.markDownloadRequested(library.recordings.value[0]!)
    await vi.waitFor(() => expect(library.recordings.value[0]?.cacheState).toBe('saved'))
    const restored = await new BrowserRecordingCache(factory).load(source)
    expect(restored).toHaveLength(1)
    expect(restored[0]?.audioDownloadRequested).toBe(true)
  })
})
