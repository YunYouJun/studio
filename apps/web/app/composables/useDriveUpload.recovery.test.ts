import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, reject, resolve }
}

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  uploadFile: vi.fn(),
  user: null as unknown,
}))

vi.mock('./useStudioUser', () => ({
  useStudioUser: () => ({ user: mocks.user }),
}))

vi.mock('ofetch', () => ({
  $fetch: mocks.fetch,
}))

vi.mock('cos-js-sdk-v5', () => ({
  default: class MockCos {
    uploadFile = mocks.uploadFile
  },
}))

describe('useDriveUpload real-session recovery scoping', () => {
  const storageMap = new Map<string, string>()

  beforeEach(() => {
    storageMap.clear()
    mocks.fetch.mockReset()
    mocks.uploadFile.mockReset()
    mocks.user = ref({ uid: 'user-1' })

    const fakeLocalStorage: Storage = {
      get length() {
        return storageMap.size
      },
      clear() {
        storageMap.clear()
      },
      getItem(key: string) {
        return storageMap.get(key) ?? null
      },
      key(index: number) {
        return [...storageMap.keys()][index] ?? null
      },
      removeItem(key: string) {
        storageMap.delete(key)
      },
      setItem(key: string, value: string) {
        storageMap.set(key, value)
      },
    }

    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', fakeLocalStorage)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('does not let stale A#1 completing ready clear active A#2 checkpoint across A -> B -> A switch', async () => {
    const { useDriveUpload } = await import('./useDriveUpload')

    const a1Sha = sha256Hex('bytes-a1')
    const a2Bytes = 'bytes-a2'
    const a2Sha = sha256Hex(a2Bytes)
    const aCheckpointKey = 'studio-upload:user-1:asset:campaign-a'

    storageMap.set(aCheckpointKey, JSON.stringify({
      bytes: 8,
      key: 'key-a1',
      lastModified: 1,
      name: 'a1.mp4',
      savedAt: Date.now(),
      stage: 'verifying',
      uploadId: 'upl-a1',
    }))

    const a1StatusStarted = deferred<void>()
    const a1StatusFinish = deferred<{ receipt: { assetId: string, id: string, sha256: string }, status: 'ready' }>()
    const a2VerifyStarted = deferred<void>()
    const a2VerifyFinish = deferred<{ assetId: string, id: string, sha256: string }>()
    let a1StatusCalls = 0

    mocks.fetch.mockImplementation(async (url: string, init?: { body?: { name?: string } }) => {
      if (url === '/api/drive/uploads/upl-a1') {
        a1StatusCalls += 1
        if (a1StatusCalls === 1) {
          a1StatusStarted.resolve()
          return a1StatusFinish.promise
        }
        return { errorCode: 'PROVIDER_ERROR', retryable: true, status: 'failed' }
      }
      if (url === '/api/drive/uploads') {
        const name = init?.body?.name ?? 'unknown.bin'
        return {
          capability: {
            credentials: {
              bucket: 'test-bucket',
              expiredTime: 9_999_999_999,
              region: 'ap-shanghai',
              securityToken: 'tok',
              startTime: 0,
              tmpSecretId: 'sid',
              tmpSecretKey: 'skey',
            },
            expiresAt: '2099-01-01T00:00:00Z',
            stagingKey: `staging-${name}`,
          },
          item: { id: `itm-${name}` },
          uploadId: `upl-${name}`,
        }
      }
      if (url === '/api/drive/uploads/upl-a2.mp4/verify') {
        a2VerifyStarted.resolve()
        return a2VerifyFinish.promise
      }
      throw new Error(`Unexpected $fetch call: ${url}`)
    })

    mocks.uploadFile.mockResolvedValue({})

    const scopeKey = ref('asset:campaign-a')
    const scope = effectScope()
    const driveUpload = scope.run(() => useDriveUpload(() => scopeKey.value))!

    try {
      // Start A#1 restore on scope A and wait until status polling for A#1 is in flight.
      const a1RestorePromise = driveUpload.resumeVerification(false)
      await a1StatusStarted.promise

      // Switch A -> B -> A while A#1's status request is still pending.
      scopeKey.value = 'asset:campaign-b'
      await nextTick()
      scopeKey.value = 'asset:campaign-a'
      await nextTick()
      // Allow A#2's initial failed-status auto-restore attempt to settle, forget stale A#1 checkpoint, and start A#2 upload.
      await new Promise(resolve => setTimeout(resolve, 10))
      driveUpload.forget()

      const a2UploadPromise = driveUpload.upload(new File([a2Bytes], 'a2.mp4', { lastModified: 2, type: 'video/mp4' }))
      await a2VerifyStarted.promise
      expect(JSON.parse(storageMap.get(aCheckpointKey)!)).toMatchObject({
        name: 'a2.mp4',
        stage: 'verifying',
        uploadId: 'upl-a2.mp4',
      })

      // Stale A#1 now resolves ready; guardedCheckpoint.clear() must NOT erase A#2's checkpoint.
      a1StatusFinish.resolve({
        receipt: { assetId: 'itm-a1', id: 'itm-a1', sha256: a1Sha },
        status: 'ready',
      })
      await a1RestorePromise

      expect(driveUpload.restored.value).toBeUndefined()
      expect(storageMap.get(aCheckpointKey)).toBeDefined()
      expect(JSON.parse(storageMap.get(aCheckpointKey)!)).toMatchObject({
        name: 'a2.mp4',
        stage: 'verifying',
        uploadId: 'upl-a2.mp4',
      })

      // Active A#2 completes and clears its own checkpoint cleanly.
      a2VerifyFinish.resolve({ assetId: 'itm-a2.mp4', id: 'itm-a2.mp4', sha256: a2Sha })
      await expect(a2UploadPromise).resolves.toMatchObject({
        assetId: 'itm-a2.mp4',
        sha256: a2Sha,
      })
      expect(storageMap.get(aCheckpointKey)).toBeUndefined()
    }
    finally {
      scope.stop()
    }
  })
})
