import { describe, expect, it, vi } from 'vitest'
import { driveUploadCheckpoint } from './drive-upload-checkpoint'

describe('upload checkpoint storage', () => {
  it('persists only allowlisted metadata and expires old state', () => {
    let raw: string | null = null
    const storage = { getItem: () => raw, setItem: (_key: string, value: string) => raw = value, removeItem: () => raw = null }
    const store = driveUploadCheckpoint(storage, 'test')
    const saved = { uploadId: 'upl_test', key: 'test-key', bytes: 5, name: 'test.png', savedAt: Date.now(), securityToken: 'secret' }
    store.write(saved)
    expect(raw).not.toContain('secret')
    expect(store.read()?.uploadId).toBe('upl_test')
    store.write({ ...saved, savedAt: Date.now() - 8 * 86400_000 })
    expect(store.read()).toBeUndefined()
    expect(raw).toBeNull()
  })
  it('tolerates disabled browser storage and malformed records', () => {
    const store = driveUploadCheckpoint({ getItem: () => {
      throw new Error('disabled')
    }, setItem: vi.fn(), removeItem: vi.fn() }, 'test')
    expect(store.read()).toBeUndefined()
    expect(driveUploadCheckpoint({ getItem: () => '{', setItem: vi.fn(), removeItem: vi.fn() }, 'test').read()).toBeUndefined()
  })
})
