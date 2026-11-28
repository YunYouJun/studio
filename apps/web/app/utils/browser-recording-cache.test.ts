import type { CachedRecording, RecordingCaptureChunk, RecordingCaptureSource } from '../../shared/recording-capture-types'
import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { BrowserRecordingCache, matchesLegacyRecordingRoute, recordingBucket, recordingFilename } from './browser-recording-cache'

const source: RecordingCaptureSource = { label: 'Master 687', revision: 687, contentHash: 'hash-687', sourceUrl: 'https://example.test/doc', role: 'author' }
function take(id = 'one', overrides: Partial<CachedRecording> = {}): CachedRecording {
  return {
    id,
    blob: new Blob(['recording bytes'], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    durationMs: 1200,
    recordedAt: '2026-10-07T01:00:00.000Z',
    deviceLabel: 'test microphone',
    source: { ...source },
    filename: `${id}.webm`,
    audioDownloadRequested: false,
    ...overrides,
  }
}

function chunk(index: number, text: string, id = 'interrupted'): RecordingCaptureChunk {
  return { ...take(id), index, blob: new Blob([text]), durationMs: (index + 1) * 1000 }
}

describe('local recording recovery cache', () => {
  it('upgrades the original cache without losing existing takes', async () => {
    const factory = new IDBFactory()
    await new Promise<void>((resolve, reject) => {
      const opening = factory.open('studio-recordings', 1)
      opening.onupgradeneeded = () => {
        const store = opening.result.createObjectStore('takes', { keyPath: 'id' })
        store.createIndex('bucket', 'bucket')
        store.put({ ...take('legacy'), bucket: recordingBucket(source) })
      }
      opening.onerror = () => reject(opening.error)
      opening.onsuccess = () => {
        opening.result.close()
        resolve()
      }
    })
    const cache = new BrowserRecordingCache(factory)
    await cache.appendChunk(chunk(0, 'new-session'))
    expect((await cache.load(source)).map(item => item.id)).toEqual(['legacy'])
    expect(await cache.loadDrafts(source)).toHaveLength(1)
  })

  it('restores audio bytes and original metadata after creating a new cache instance', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    const original = take()
    await cache.save(original)
    const restored = await new BrowserRecordingCache(factory).load(source)
    expect(restored).toHaveLength(1)
    expect(await restored[0]!.blob.text()).toBe('recording bytes')
    expect(restored[0]).toMatchObject({ filename: 'one.webm', source, durationMs: 1200, audioDownloadRequested: false })
    expect(restored[0]).not.toHaveProperty('url')
  })

  it('marks test filenames and preserves the purpose through caching and interrupted recovery', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    const testSource = { ...source, purpose: 'test' as const, segmentId: 'opening', takeNumber: 1 }
    const original = take('test-recording', { source: testSource })
    original.filename = recordingFilename(original)
    await cache.save(original)
    await cache.save(take('legacy-normal'))
    await cache.appendChunk({ ...chunk(0, 'test audio'), source: testSource })
    const reloaded = new BrowserRecordingCache(factory)
    expect((await reloaded.loadDrafts(source))[0]?.source.purpose).toBe('test')
    const recovered = await reloaded.recoverDraft('interrupted')
    expect(recovered?.source).toEqual(testSource)
    expect(recovered?.filename).toMatch(/^studio-test-author-/u)
    const saved = await reloaded.load(source)
    expect(saved.find(item => item.id === original.id)).toMatchObject({ filename: original.filename, source: testSource })
    expect(original.filename).toMatch(/^studio-test-author-/u)
    expect(saved.find(item => item.id === 'legacy-normal')?.source.purpose).toBeUndefined()
    expect(recordingFilename(take('normal'))).toMatch(/^studio-author-/u)
  })

  it('keeps old revisions and roles together while isolating another document', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    await cache.save(take())
    const revised = { ...source, label: 'Master 688', revision: 688, contentHash: 'hash-688', role: 'xiaoyun' }
    await cache.save(take('two', { source: revised, recordedAt: '2026-10-07T02:00:00.000Z' }))
    await cache.save(take('other', { source: { ...source, sourceUrl: 'https://example.test/other' } }))
    const restored = await cache.load(revised)
    expect(restored.map(item => item.id)).toEqual(['one', 'two'])
    expect(restored[0]!.source.revision).toBe(687)
    expect(restored[1]!.source.role).toBe('xiaoyun')
    expect(await cache.load({ ...source, sourceUrl: 'https://example.test/other' })).toHaveLength(1)
  })

  it('updates download-request status without duplicating or rewriting the source', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    const recording = take()
    await cache.save(recording)
    await cache.save({ ...recording, audioDownloadRequested: true })
    const restored = await cache.load(source)
    expect(restored).toHaveLength(1)
    expect(restored[0]!.audioDownloadRequested).toBe(true)
    expect(restored[0]!.source).toEqual(source)
    await cache.remove(recording.id)
    expect(await cache.load(source)).toEqual([])
  })

  it('retains existing audio when a later uncloneable write fails', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    await cache.save(take())
    await expect(cache.save(take('bad', { blob: (() => {}) as unknown as Blob }))).rejects.toThrow()
    expect((await cache.load(source)).map(item => item.id)).toEqual(['one'])
  })

  it('rejects unavailable storage instead of reporting a successful save', async () => {
    const factory = {
      open: () => {
        throw new DOMException('Denied', 'SecurityError')
      },
    } as unknown as IDBFactory
    const cache = new BrowserRecordingCache(factory)
    await expect(cache.save(take())).rejects.toThrow('Denied')
    await expect(cache.load(source)).rejects.toThrow('Denied')
  })

  it('uses stable script references without mixing unrelated local scripts', () => {
    expect(recordingBucket({ ...source, sourceUrl: undefined, artifactRef: 'campaigns/a/script.md' })).toBe('artifact:campaigns/a/script.md')
    expect(recordingBucket({ ...source, sourceUrl: undefined, artifactRef: 'campaigns/b/script.md' })).not.toBe('artifact:campaigns/a/script.md')
  })

  it('recovers individual chunks in order after a fresh cache instance and marks the partial take', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    await cache.appendChunk(chunk(2, 'third'))
    await cache.appendChunk(chunk(0, 'first'))
    await cache.appendChunk(chunk(1, 'second'))
    const reloaded = new BrowserRecordingCache(factory)
    const recovered = await reloaded.recoverDraft('interrupted')
    expect(await recovered?.blob.text()).toBe('firstsecondthird')
    expect(recovered).toMatchObject({ id: 'interrupted', durationMs: 3000, source, recovered: true })
    expect(await reloaded.loadDrafts(source)).toEqual([])
    expect(await reloaded.load(source)).toHaveLength(1)
  })

  it('does not join chunks across a missing write or delete the remaining journal', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    await cache.appendChunk(chunk(0, 'first'))
    await cache.appendChunk(chunk(2, 'after-missing-chunk'))
    const recovered = await cache.recoverDraft('interrupted')
    expect(await recovered?.blob.text()).toBe('first')
    expect(recovered?.durationMs).toBe(1000)
    expect(await cache.loadDrafts(source)).toHaveLength(1)
    await cache.appendChunk(chunk(1, 'second'))
    expect(await (await cache.recoverDraft('interrupted'))?.blob.text()).toBe('firstsecondafter-missing-chunk')
    expect(await cache.loadDrafts(source)).toHaveLength(0)
  })

  it('atomically finalizes one take, clears its journal, and ignores a late chunk', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    await cache.appendChunk(chunk(0, 'first'))
    await cache.save(take('interrupted', { blob: new Blob(['firstfinal']) }))
    await cache.appendChunk(chunk(1, 'late'))
    expect(await cache.loadDrafts(source)).toHaveLength(0)
    expect(await cache.recoverDraft('interrupted')).toMatchObject({ id: 'interrupted' })
    const restored = await cache.load(source)
    expect(restored).toHaveLength(1)
    expect(await restored[0]?.blob.text()).toBe('firstfinal')
    expect(restored[0]?.recovered).toBeUndefined()
  })

  it('keeps the journal when committing the final take fails', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    await cache.appendChunk(chunk(0, 'safe'))
    await expect(cache.save(take('interrupted', { blob: (() => {}) as unknown as Blob }))).rejects.toThrow()
    expect(await cache.loadDrafts(source)).toHaveLength(1)
    expect(await (await cache.recoverDraft('interrupted'))?.blob.text()).toBe('safe')
  })

  it('keeps an active journal during explicit copy recovery and subsequent download bookkeeping', async () => {
    const cache = new BrowserRecordingCache(new IDBFactory())
    await cache.appendChunk(chunk(0, 'first'))
    const partial = (await cache.recoverDraft('interrupted', true))!
    await cache.save({ ...partial, audioDownloadRequested: true })
    expect(await cache.loadDrafts(source)).toHaveLength(1)
    await cache.appendChunk(chunk(1, 'second'))
    expect(await (await cache.recoverDraft('interrupted', true))?.blob.text()).toBe('firstsecond')
    await cache.save(take('interrupted', { blob: new Blob(['firstsecondfinal']) }))
    // A stale recovered preview in the other tab cannot overwrite the complete original.
    await cache.save({ ...partial, audioDownloadRequested: true })
    const saved = await cache.load(source)
    expect(saved).toHaveLength(1)
    expect(await saved[0]?.blob.text()).toBe('firstsecondfinal')
    expect(saved[0]?.recovered).toBeUndefined()
    expect(await cache.loadDrafts(source)).toHaveLength(0)
  })

  it('lists all cached takes and drafts across buckets and matches legacy route ids', async () => {
    const factory = new IDBFactory()
    const cache = new BrowserRecordingCache(factory)
    const legacyDraftSource: RecordingCaptureSource = {
      artifactRef: 'draft-demo/script.md',
      contentHash: 'hash-legacy',
      label: '草稿 draft-demo · 试读',
      revision: 1,
      sourceUrl: 'https://example.test/docs/draft-demo',
    }
    const otherSource: RecordingCaptureSource = {
      campaignId: 'other-camp',
      contentHash: 'hash-other',
      label: 'Other Campaign',
      revision: 2,
    }
    await cache.save(take('legacy-1', { recordedAt: '2026-10-07T02:00:00.000Z', source: legacyDraftSource }))
    await cache.save(take('other-1', { recordedAt: '2026-10-07T01:00:00.000Z', source: otherSource }))
    await cache.appendChunk({ ...take('draft-1', { source: legacyDraftSource }), index: 0, blob: new Blob(['part']), durationMs: 500 })

    const allTakes = await cache.loadAll()
    const allDrafts = await cache.loadAllDrafts()
    expect(allTakes.map(item => item.id)).toEqual(['other-1', 'legacy-1'])
    expect(allDrafts.map(item => item.id)).toEqual(['draft-1'])

    expect(matchesLegacyRecordingRoute(legacyDraftSource, 'draft-demo')).toBe(true)
    expect(matchesLegacyRecordingRoute({ ...otherSource, campaignId: 'draft-demo' }, 'draft-demo')).toBe(true)
    expect(matchesLegacyRecordingRoute({ ...otherSource, artifactRef: 'draft-demo/script.md', campaignId: 'other-camp' }, 'draft-demo')).toBe(false)
    expect(matchesLegacyRecordingRoute({ contentHash: 'h', label: '草稿 draft-demo-other · 试读', revision: 1, sourceUrl: 'https://example.test/docs/draft-demo-other' }, 'draft-demo')).toBe(false)
    expect(matchesLegacyRecordingRoute({ contentHash: 'h', label: '草稿 draft-demo · 试读', revision: 1 }, 'draft-demo')).toBe(true)
    expect(matchesLegacyRecordingRoute(otherSource, 'draft-demo')).toBe(false)
    expect(matchesLegacyRecordingRoute(otherSource, '')).toBe(false)
  })
})
