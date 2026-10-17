import { describe, expect, it, vi } from 'vitest'
import { recordingArchiveCheckpoint } from './recording-archive-checkpoint'

function fixture() {
  const entries = new Map<string, string>()
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
  const scope = { userUid: 'owner', campaignId: 'campaign-1', recordingId: 'recording-1', sha256: 'a'.repeat(64) }
  const upload = { id: 'upl_1', assetId: 'itm_1', sha256: scope.sha256 }
  return { entries, storage, scope, upload }
}

describe('recording archive checkpoint', () => {
  it('restores a verified reference after reload and clears it after association', () => {
    const { entries, storage, scope, upload } = fixture()
    expect(recordingArchiveCheckpoint(storage, scope).write(upload)).toBe(true)
    const reloaded = recordingArchiveCheckpoint(storage, scope)
    expect(reloaded.read()).toEqual(upload)
    reloaded.clear()
    expect(reloaded.read()).toBeUndefined()
    expect(entries.size).toBe(0)
  })

  it('isolates users, campaigns, recording IDs and content hashes', () => {
    const { storage, scope, upload } = fixture()
    recordingArchiveCheckpoint(storage, scope).write(upload)
    for (const patch of [{ userUid: 'other' }, { campaignId: 'other' }, { recordingId: 'other' }, { sha256: 'b'.repeat(64) }]) {
      const other = recordingArchiveCheckpoint(storage, { ...scope, ...patch })
      expect(other.read()).toBeUndefined()
      other.clear()
    }
    expect(recordingArchiveCheckpoint(storage, scope).read()).toEqual(upload)
  })

  it('normalizes hash casing and allowlists metadata without copying tokens', () => {
    const { entries, storage, scope, upload } = fixture()
    const store = recordingArchiveCheckpoint(storage, { ...scope, sha256: scope.sha256.toUpperCase() })
    expect(store.write({ ...upload, sha256: upload.sha256.toUpperCase(), securityToken: 'secret', blob: 'audio bytes' } as typeof upload)).toBe(true)
    expect(recordingArchiveCheckpoint(storage, scope).read()).toEqual(upload)
    const value = JSON.parse([...entries.values()][0]!)
    expect(value).toEqual({ schemaVersion: 1, scope, upload })
  })

  it.each([
    { schemaVersion: 2 },
    { scope: { userUid: 'intruder' } },
    { upload: { id: 'upl_1', assetId: 'itm_1', sha256: 'b'.repeat(64) } },
    { upload: { id: '', assetId: 'itm_1', sha256: 'a'.repeat(64) } },
    { upload: { id: 'upl_1', assetId: 'x'.repeat(161), sha256: 'a'.repeat(64) } },
  ])('rejects tampered identity, hash or invalid receipt fields: %j', (patch) => {
    const { entries, storage, scope, upload } = fixture()
    const store = recordingArchiveCheckpoint(storage, scope)
    store.write(upload)
    const key = [...entries.keys()][0]!
    entries.set(key, JSON.stringify({ schemaVersion: 1, scope, upload, ...patch }))
    expect(store.read()).toBeUndefined()
    expect(entries.size).toBe(0)
  })

  it('does not write receipts for different bytes or invalid scopes', () => {
    const { entries, storage, scope, upload } = fixture()
    expect(recordingArchiveCheckpoint(storage, scope).write({ ...upload, sha256: 'b'.repeat(64) })).toBe(false)
    expect(recordingArchiveCheckpoint(storage, { ...scope, userUid: '' }).write(upload)).toBe(false)
    expect(recordingArchiveCheckpoint(storage, { ...scope, sha256: 'invalid' }).write(upload)).toBe(false)
    expect(entries.size).toBe(0)
  })

  it('tolerates unavailable storage, quota failures, malformed JSON and blocked cleanup', () => {
    const { scope, upload } = fixture()
    const disabled = {
      getItem: () => { throw new Error('disabled') },
      setItem: () => { throw new Error('quota') },
      removeItem: () => { throw new Error('disabled') },
    }
    const store = recordingArchiveCheckpoint(disabled, scope)
    expect(store.read()).toBeUndefined()
    expect(store.write(upload)).toBe(false)
    expect(() => store.clear()).not.toThrow()
    expect(recordingArchiveCheckpoint(undefined, scope).read()).toBeUndefined()
    expect(recordingArchiveCheckpoint(undefined, scope).write(upload)).toBe(false)
    const malformed = { getItem: () => '{', setItem: vi.fn(), removeItem: vi.fn() }
    expect(recordingArchiveCheckpoint(malformed, scope).read()).toBeUndefined()
    expect(malformed.removeItem).toHaveBeenCalledOnce()
  })
})
