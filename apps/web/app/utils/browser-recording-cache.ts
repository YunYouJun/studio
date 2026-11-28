import type { CachedRecording, RecordingCaptureChunk, RecordingCaptureSession, RecordingCaptureSource } from '../../shared/recording-capture-types'
import { recordingExtension } from './browser-audio-capture'

interface StoredRecording extends CachedRecording {
  bucket: string
}

interface StoredDraft extends RecordingCaptureSession {
  bucket: string
}

interface StoredChunk {
  recordingId: string
  index: number
  blob: Blob
  durationMs: number
}

/** Stable across source revisions and roles; old takes retain their own source snapshot. */
export function recordingBucket(source: RecordingCaptureSource): string {
  return source.sourceUrl ? `source:${source.sourceUrl}` : source.artifactRef ? `artifact:${source.artifactRef}` : `label:${source.label}`
}

function hasPathSegment(path: string, target: string): boolean {
  for (const segment of path.split('/')) {
    if (!segment)
      continue
    let decoded = segment
    try {
      decoded = decodeURIComponent(segment)
    }
    catch {}
    for (const candidate of new Set([segment, decoded])) {
      if (candidate === target || candidate === `${target}.md` || candidate === `${target}.json`)
        return true
    }
  }
  return false
}

/** Matches browser-cached recordings from legacy draft/script links before Campaign consolidation. */
export function matchesLegacyRecordingRoute(source: RecordingCaptureSource, routeId: string): boolean {
  const id = routeId.trim()
  if (!id)
    return false
  if (source.campaignId?.trim())
    return source.campaignId.trim() === id
  if (source.artifactRef && hasPathSegment(source.artifactRef, id))
    return true
  if (source.sourceUrl) {
    let pathname = source.sourceUrl.split(/[?#]/u)[0] ?? ''
    try {
      pathname = new URL(source.sourceUrl, 'http://localhost').pathname
    }
    catch {}
    if (hasPathSegment(pathname, id))
      return true
  }
  if (source.label) {
    const tokens = source.label.split(/[\s·/:()（）【】[\]]+/u).filter(Boolean)
    if (tokens.includes(id))
      return true
  }
  return false
}

export function recordingFilename(recording: RecordingCaptureSession): string {
  const segment = recording.source.segmentTitle?.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 48)
  const take = recording.source.takeNumber ? `take${String(recording.source.takeNumber).padStart(2, '0')}` : ''
  return `${['studio', recording.source.purpose === 'test' ? 'test' : '', recording.source.role || 'author', segment, take, recording.recordedAt.replace(/[:.]/g, '-'), recording.id.slice(0, 8)].filter(Boolean).join('-')}.${recordingExtension(recording.mimeType)}`
}

function isRecording(value: unknown): value is StoredRecording {
  if (!value || typeof value !== 'object')
    return false
  const item = value as Partial<StoredRecording>
  return typeof item.id === 'string' && item.blob instanceof Blob && item.blob.size > 0
    && typeof item.filename === 'string' && typeof item.mimeType === 'string'
    && typeof item.recordedAt === 'string' && typeof item.deviceLabel === 'string'
    && typeof item.durationMs === 'number' && Number.isFinite(item.durationMs) && item.durationMs >= 0
    && typeof item.audioDownloadRequested === 'boolean' && typeof item.source?.label === 'string'
    && typeof item.source.contentHash === 'string' && ['string', 'number'].includes(typeof item.source.revision)
}

function storedRecording(recording: CachedRecording): StoredRecording {
  return {
    id: recording.id,
    blob: recording.blob,
    mimeType: recording.mimeType,
    durationMs: recording.durationMs,
    recordedAt: recording.recordedAt,
    deviceLabel: recording.deviceLabel,
    deviceId: recording.deviceId,
    source: { ...recording.source },
    filename: recording.filename,
    audioDownloadRequested: recording.audioDownloadRequested,
    recovered: recording.recovered,
    bucket: recordingBucket(recording.source),
  }
}

/** Local recovery cache, never a canonical Drive asset or a Studio recording receipt. */
export class BrowserRecordingCache {
  constructor(private factory: IDBFactory, private name = 'studio-recordings') {}

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = this.factory.open(this.name, 2)
      let finished = false
      const fail = (error: unknown) => {
        finished = true
        reject(error)
      }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('takes')) {
          const store = request.result.createObjectStore('takes', { keyPath: 'id' })
          store.createIndex('bucket', 'bucket')
        }
        if (!request.result.objectStoreNames.contains('drafts')) {
          const store = request.result.createObjectStore('drafts', { keyPath: 'id' })
          store.createIndex('bucket', 'bucket')
        }
        if (!request.result.objectStoreNames.contains('chunks')) {
          const store = request.result.createObjectStore('chunks', { keyPath: ['recordingId', 'index'] })
          store.createIndex('recordingId', 'recordingId')
        }
      }
      request.onblocked = () => fail(new Error('Recording cache is blocked by another tab'))
      request.onerror = () => fail(request.error)
      request.onsuccess = () => {
        if (finished) {
          request.result.close()
        }
        else {
          request.result.onversionchange = () => request.result.close()
          resolve(request.result)
        }
      }
    })
  }

  private async transact<T>(stores: string[], mode: IDBTransactionMode, run: (transaction: IDBTransaction, result: (value: T) => void) => void): Promise<T> {
    const database = await this.open()
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(stores, mode)
        let result: T
        transaction.onabort = () => reject(transaction.error ?? new Error('Recording cache transaction aborted'))
        transaction.onerror = () => reject(transaction.error ?? new Error('Recording cache transaction failed'))
        transaction.oncomplete = () => resolve(result)
        try {
          run(transaction, (value) => {
            result = value
          })
        }
        catch (error) {
          transaction.abort()
          reject(error)
        }
      })
    }
    finally { database.close() }
  }

  private clearDraft(transaction: IDBTransaction, id: string): void {
    transaction.objectStore('drafts').delete(id)
    const cursor = transaction.objectStore('chunks').index('recordingId').openCursor(id)
    cursor.onsuccess = () => {
      const entry = cursor.result
      if (entry) {
        entry.delete()
        entry.continue()
      }
    }
  }

  async load(source: RecordingCaptureSource): Promise<CachedRecording[]> {
    const values = await this.transact<unknown[]>(['takes'], 'readonly', (transaction, done) => {
      const request = transaction.objectStore('takes').index('bucket').getAll(recordingBucket(source))
      request.onsuccess = () => done(request.result)
    })
    return values.filter(isRecording).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
  }

  async loadDrafts(source: RecordingCaptureSource): Promise<RecordingCaptureSession[]> {
    return this.transact<StoredDraft[]>(['drafts'], 'readonly', (transaction, done) => {
      const request = transaction.objectStore('drafts').index('bucket').getAll(recordingBucket(source))
      request.onsuccess = () => done(request.result)
    })
  }

  async loadAll(): Promise<CachedRecording[]> {
    const values = await this.transact<unknown[]>(['takes'], 'readonly', (transaction, done) => {
      const request = transaction.objectStore('takes').getAll()
      request.onsuccess = () => done(request.result)
    })
    return values.filter(isRecording).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
  }

  async loadAllDrafts(): Promise<RecordingCaptureSession[]> {
    return this.transact<StoredDraft[]>(['drafts'], 'readonly', (transaction, done) => {
      const request = transaction.objectStore('drafts').getAll()
      request.onsuccess = () => done(request.result)
    })
  }

  async appendChunk(chunk: RecordingCaptureChunk): Promise<void> {
    await this.transact<void>(['takes', 'drafts', 'chunks'], 'readwrite', (transaction) => {
      const takes = transaction.objectStore('takes').get(chunk.id)
      takes.onsuccess = () => {
        // A delayed chunk must not resurrect a successfully finalized session.
        if (takes.result && !takes.result.recovered)
          return
        const drafts = transaction.objectStore('drafts')
        const existing = drafts.get(chunk.id)
        existing.onsuccess = () => {
          const draft: StoredDraft = {
            id: chunk.id,
            mimeType: chunk.mimeType,
            durationMs: Math.max(existing.result?.durationMs ?? 0, chunk.durationMs),
            recordedAt: chunk.recordedAt,
            deviceLabel: chunk.deviceLabel,
            deviceId: chunk.deviceId,
            source: { ...chunk.source },
            bucket: recordingBucket(chunk.source),
          }
          drafts.put(draft)
          transaction.objectStore('chunks').put({ recordingId: chunk.id, index: chunk.index, blob: chunk.blob, durationMs: chunk.durationMs } satisfies StoredChunk)
        }
      }
    })
  }

  async save(recording: CachedRecording): Promise<void> {
    await this.transact<void>(['takes', 'drafts', 'chunks'], 'readwrite', (transaction) => {
      const takes = transaction.objectStore('takes')
      const existing = takes.get(recording.id)
      existing.onsuccess = () => {
        if (recording.recovered && existing.result && !existing.result.recovered)
          return
        takes.put(storedRecording(recording))
        // The complete take and removal of its journal commit together or neither does.
        // Saving a manually recovered preview must not touch another tab's journal.
        if (!recording.recovered)
          this.clearDraft(transaction, recording.id)
      }
    })
  }

  /** Call under the session's Web Lock, or preserve its journal for an explicit read-only recovery. */
  async recoverDraft(id: string, preserveDraft = false): Promise<CachedRecording | undefined> {
    return this.transact<CachedRecording | undefined>(['takes', 'drafts', 'chunks'], 'readwrite', (transaction, done) => {
      const take = transaction.objectStore('takes').get(id)
      take.onsuccess = () => {
        if (isRecording(take.result) && !take.result.recovered) {
          done(take.result)
          return
        }
        const draftRequest = transaction.objectStore('drafts').get(id)
        draftRequest.onsuccess = () => {
          const draft: StoredDraft | undefined = draftRequest.result
          if (!draft)
            return
          const request = transaction.objectStore('chunks').index('recordingId').getAll(id)
          request.onsuccess = () => {
            const ordered = (request.result as StoredChunk[]).sort((a, b) => a.index - b.index)
            const contiguous: StoredChunk[] = []
            for (const chunk of ordered) {
              if (chunk.index !== contiguous.length)
                break
              contiguous.push(chunk)
            }
            if (!contiguous.length)
              return
            // Incomplete containers may require repair; never claim the partial file is playable.
            const recording = storedRecording({
              ...draft,
              blob: new Blob(contiguous.map(chunk => chunk.blob), { type: draft.mimeType }),
              durationMs: contiguous.at(-1)!.durationMs,
              filename: recordingFilename(draft),
              audioDownloadRequested: false,
              recovered: true,
            })
            transaction.objectStore('takes').put(recording)
            // Preserve non-contiguous bytes too: a failed chunk write may have left a gap.
            if (!preserveDraft && contiguous.length === ordered.length)
              this.clearDraft(transaction, id)
            done(recording)
          }
        }
      }
    })
  }

  async remove(id: string): Promise<void> {
    await this.transact<void>(['takes'], 'readwrite', transaction => transaction.objectStore('takes').delete(id))
  }
}
