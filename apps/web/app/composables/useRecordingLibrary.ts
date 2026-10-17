import type { CachedRecording, CapturedRecording, RecordingCaptureCacheState, RecordingCaptureChunk, RecordingCaptureSource, RecordingPreview } from '../../shared/recording-capture-types'
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { BrowserRecordingCache, recordingBucket, recordingFilename } from '../utils/browser-recording-cache'

export function useRecordingLibrary(source: () => RecordingCaptureSource) {
  const recordings = shallowRef<RecordingPreview[]>([])
  const restoring = shallowRef(false)
  const cacheError = shallowRef('')
  const captureCacheState = shallowRef<RecordingCaptureCacheState>('idle')
  const persistedMs = shallowRef(0)
  const recoveryAvailable = shallowRef(false)
  const captureCacheMessage = computed(() => ({
    idle: '',
    saving: persistedMs.value ? `正在保存新片段，已缓存至 ${(persistedMs.value / 1000).toFixed(1)} 秒` : '正在准备录音分片缓存…',
    saved: `已持续缓存至 ${(persistedMs.value / 1000).toFixed(1)} 秒；仍请结束后下载原件`,
    failed: '部分录音尚未缓存，请保持此页打开；结束后先下载原件。已缓存片段仍保留。',
    unavailable: '本机缓存不可用，录音只保留在此页；结束后请先下载原件。',
  })[captureCacheState.value])
  // A download click cannot prove that the browser saved a durable original.
  const unsaved = computed(() => recordings.value.some(item => item.cacheState !== 'saved'))
  const bucket = computed(() => recordingBucket(source()))
  let cache: BrowserRecordingCache | undefined
  let mounted = false
  let disposed = false
  let request = 0
  let activeSessionId = ''
  const saves = new Map<string, Promise<void>>()
  const draftSaves = new Map<string, Promise<void>>()
  const releases = new Map<string, () => void>()
  const failedDrafts = new Set<string>()

  function locks(): LockManager | undefined {
    return typeof navigator === 'undefined' ? undefined : navigator.locks
  }

  function lockName(id: string): string {
    return `studio-recording:${id}`
  }

  function update(id: string, change: Partial<RecordingPreview>): void {
    if (!disposed)
      recordings.value = recordings.value.map(item => item.id === id ? { ...item, ...change } : item)
  }

  async function recoverDrafts(selectedSource: RecordingCaptureSource, explicit: boolean): Promise<void> {
    if (!cache)
      return
    const drafts = await cache.loadDrafts(selectedSource)
    const manager = locks()
    recoveryAvailable.value = !manager && drafts.length > 0
    for (const draft of drafts) {
      if (releases.has(draft.id) || draft.id === activeSessionId)
        continue
      if (manager) {
        // ifAvailable never waits for or steals a different tab's live recording.
        await manager.request(lockName(draft.id), { ifAvailable: true }, async (lock) => {
          if (lock)
            await cache!.recoverDraft(draft.id)
        })
      }
      else if (explicit) {
        // Without cross-tab ownership, only copy a snapshot. Never remove its journal.
        await cache.recoverDraft(draft.id, true)
      }
    }
  }

  async function restore(explicit = false): Promise<void> {
    const current = ++request
    const selectedSource = { ...source() }
    const selectedBucket = recordingBucket(selectedSource)
    // An unsaved in-memory take must survive switching source while a write is failing.
    for (const item of recordings.value.filter(item => recordingBucket(item.source) !== selectedBucket && item.cacheState === 'saved'))
      URL.revokeObjectURL(item.url)
    recordings.value = recordings.value.filter(item => recordingBucket(item.source) === selectedBucket || item.cacheState !== 'saved')
    restoring.value = true
    try {
      if (!cache)
        throw new Error('No recording cache')
      await recoverDrafts(selectedSource, explicit)
      const saved = await cache.load(selectedSource)
      if (disposed || current !== request)
        return
      const currentById = new Map(recordings.value.map(item => [item.id, item]))
      for (const item of saved) {
        const existing = currentById.get(item.id)
        if (!existing || (existing.recovered && existing.cacheState === 'saved' && (!item.recovered || item.durationMs > existing.durationMs))) {
          if (existing)
            URL.revokeObjectURL(existing.url)
          currentById.set(item.id, { ...item, url: URL.createObjectURL(item.blob), cacheState: 'saved' })
        }
      }
      recordings.value = [...currentById.values()].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
    }
    catch {
      if (!disposed && current === request)
        cacheError.value = '本机缓存或恢复不可用。请保留当前页并下载原件，再重试恢复。'
    }
    finally {
      if (!disposed && current === request)
        restoring.value = false
    }
  }

  async function beginCapture(id: string): Promise<void> {
    activeSessionId = id
    persistedMs.value = 0
    captureCacheState.value = cache ? 'saving' : 'unavailable'
    const manager = locks()
    if (!manager)
      return
    await new Promise<void>((resolve, reject) => {
      void manager.request(lockName(id), async () => {
        const held = new Promise<void>((release) => {
          releases.set(id, release)
        })
        resolve()
        await held
      }).catch(reject)
    })
  }

  function appendChunk(chunk: RecordingCaptureChunk): void {
    if (chunk.id === activeSessionId && !failedDrafts.has(chunk.id) && cache)
      captureCacheState.value = 'saving'
    const previous = draftSaves.get(chunk.id) ?? Promise.resolve()
    const saving = previous.then(async () => {
      if (!cache)
        throw new Error('No recording cache')
      await cache.appendChunk(chunk)
      if (chunk.id === activeSessionId) {
        persistedMs.value = Math.max(persistedMs.value, chunk.durationMs)
        if (!failedDrafts.has(chunk.id))
          captureCacheState.value = 'saved'
      }
    }).catch(() => {
      failedDrafts.add(chunk.id)
      if (chunk.id === activeSessionId)
        captureCacheState.value = cache ? 'failed' : 'unavailable'
    })
    draftSaves.set(chunk.id, saving)
  }

  function releaseCapture(id: string): void {
    releases.get(id)?.()
    releases.delete(id)
    draftSaves.delete(id)
    failedDrafts.delete(id)
  }

  async function endEmptyCapture(id: string): Promise<void> {
    await draftSaves.get(id)
    releaseCapture(id)
    if (id === activeSessionId) {
      activeSessionId = ''
      captureCacheState.value = 'idle'
    }
  }

  async function save(recording: CachedRecording): Promise<void> {
    update(recording.id, { cacheState: 'saving' })
    const previous = saves.get(recording.id) ?? Promise.resolve()
    const saving = previous.catch(() => {}).then(async () => {
      await draftSaves.get(recording.id)
      if (!cache)
        throw new Error('No recording cache')
      await cache.save(recording)
    })
    saves.set(recording.id, saving)
    try {
      await saving
      if (saves.get(recording.id) === saving) {
        update(recording.id, { cacheState: 'saved' })
        if (!disposed)
          cacheError.value = ''
        if (recording.id === activeSessionId) {
          persistedMs.value = recording.durationMs
          captureCacheState.value = 'saved'
        }
      }
    }
    catch {
      if (saves.get(recording.id) === saving) {
        update(recording.id, { cacheState: 'failed' })
        if (!disposed)
          cacheError.value = '录音缓存失败，可能是浏览器存储空间不足。原件仍可试听和下载，请先下载到电脑。'
        if (recording.id === activeSessionId)
          captureCacheState.value = cache ? 'failed' : 'unavailable'
      }
    }
    finally {
      if (saves.get(recording.id) === saving) {
        saves.delete(recording.id)
        releaseCapture(recording.id)
      }
    }
  }

  function add(recording: CapturedRecording): void {
    const stored: CachedRecording = { ...recording, filename: recordingFilename(recording), audioDownloadRequested: false }
    if (!disposed) {
      const previous = recordings.value.find(item => item.id === recording.id)
      if (previous)
        URL.revokeObjectURL(previous.url)
      const preview: RecordingPreview = { ...stored, url: URL.createObjectURL(recording.blob), cacheState: 'saving' }
      recordings.value = [...recordings.value.filter(item => item.id !== recording.id), preview]
    }
    // The final recorder event can arrive after route teardown; still commit its bytes.
    void save(stored)
  }

  function markDownloadRequested(recording: RecordingPreview): void {
    update(recording.id, { audioDownloadRequested: true })
    // Serialize a later transaction after any initial save; avoid a stale download flag.
    void save({ ...recording, audioDownloadRequested: true })
  }

  async function remove(recording: RecordingPreview): Promise<void> {
    try {
      if (recording.cacheState === 'saving')
        return
      await cache?.remove(recording.id)
      if (!disposed) {
        recordings.value = recordings.value.filter(item => item.id !== recording.id)
        URL.revokeObjectURL(recording.url)
      }
    }
    catch { cacheError.value = '无法移除缓存，录音仍保留在列表中。' }
  }

  async function nextTakeNumber(selectedSource: RecordingCaptureSource): Promise<number> {
    const saved = cache ? await cache.load(selectedSource).catch(() => []) : []
    const drafts = cache ? await cache.loadDrafts(selectedSource).catch(() => []) : []
    const existing = new Map([...recordings.value, ...saved, ...drafts].map(item => [item.id, item]))
    const matches = [...existing.values()].filter(item => recordingBucket(item.source) === recordingBucket(selectedSource)
      && item.source.revision === selectedSource.revision && item.source.contentHash === selectedSource.contentHash
      && item.source.purpose === selectedSource.purpose
      && item.source.role === selectedSource.role && item.source.segmentId === selectedSource.segmentId)
    return Math.max(matches.length, ...matches.map(item => item.source.takeNumber ?? 0)) + 1
  }

  onMounted(() => {
    mounted = true
    try {
      if (window.indexedDB)
        cache = new BrowserRecordingCache(window.indexedDB)
    }
    catch { /* Private browsing may deny storage; recording and download still work. */ }
    void restore()
  })
  watch(bucket, () => {
    if (mounted)
      void restore()
  })
  onBeforeUnmount(() => {
    disposed = true
    ++request
    recordings.value.forEach(item => URL.revokeObjectURL(item.url))
    // Active session locks live until its final data event is cached, or the browser closes.
  })

  return { recordings, restoring, cacheError, unsaved, captureCacheState, captureCacheMessage, recoveryAvailable, recoverInterrupted: () => restore(true), add, save, markDownloadRequested, remove, beginCapture, appendChunk, endEmptyCapture, nextTakeNumber }
}
