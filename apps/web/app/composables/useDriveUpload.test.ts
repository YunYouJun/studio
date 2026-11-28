import { describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { studioUploadContentType, useDriveUpload } from './useDriveUpload'

const sessionMock = vi.hoisted(() => ({
  onProgresses: [] as Array<(progress: unknown) => void>,
  onStages: [] as Array<(stage: string) => void>,
  restoreCallbacks: [] as Array<(value: unknown) => void>,
  user: { uid: 'owner-1' },
}))

vi.mock('./useStudioUser', () => ({
  useStudioUser: () => ({ user: ref(sessionMock.user) }),
}))

vi.mock('../utils/drive-upload-session', () => ({
  createDriveUploadSession: (_transport: unknown, onStage: (stage: string) => void, onProgress: (progress: unknown) => void) => {
    sessionMock.onStages.push(onStage)
    sessionMock.onProgresses.push(onProgress)
    const sessionFn = Object.assign(async () => undefined, {
      forget: () => {},
      restore: () => new Promise((resolve) => {
        sessionMock.restoreCallbacks.push(resolve)
      }),
    })
    return sessionFn
  },
}))

describe('studioUploadContentType', () => {
  it('fills browser MIME gaps for recording transcripts', () => {
    expect(studioUploadContentType({ name: 'take-01.srt', type: '' })).toBe('application/x-subrip')
    expect(studioUploadContentType({ name: 'take-01.vtt', type: '' })).toBe('text/vtt')
    expect(studioUploadContentType({ name: 'receipt.json', type: '' })).toBe('application/json')
    expect(studioUploadContentType({ name: 'narration.wav', type: 'audio/WAV' })).toBe('audio/wav')
    expect(studioUploadContentType({ name: 'preview.gif', type: '' })).toBe('image/gif')
    expect(studioUploadContentType({ name: 'banner.avif', type: '' })).toBe('image/avif')
  })
  it.each([
    ['开场.M4A', 'audio/mp4'],
    ['take.wav', 'audio/wav'],
    ['take.mp3', 'audio/mpeg'],
    ['take.aac', 'audio/aac'],
    ['take.flac', 'audio/flac'],
    ['take.ogg', 'audio/ogg'],
    ['take.webm', 'audio/webm'],
    ['captions.srt', 'application/x-subrip'],
    ['unknown', 'application/octet-stream'],
  ])('supplies a fallback for %s', (name, expected) => {
    expect(studioUploadContentType({ name, type: '' })).toBe(expected)
  })

  it('preserves the browser MIME type', () => {
    expect(studioUploadContentType({ name: 'take.m4a', type: 'audio/x-m4a' })).toBe('audio/x-m4a')
  })
})

describe('useDriveUpload recovery scoping', () => {
  it('discards an in-flight restore result when the campaign scope switches before completion', async () => {
    const campaignId = ref('campaign-a')
    let uploadApi!: ReturnType<typeof useDriveUpload>
    const scope = effectScope()
    scope.run(() => {
      uploadApi = useDriveUpload(() => `asset:${campaignId.value}`)
    })

    // Start in-flight restore for campaign A.
    const pendingRestore = uploadApi.resumeVerification(true)
    expect(uploadApi.pending.value).toBe(true)
    campaignId.value = 'campaign-b'
    await nextTick()

    // Campaign B finishes its own restore check (nothing to restore) -> B becomes non-pending immediately
    // even while A's stale restore is still in flight.
    sessionMock.restoreCallbacks[1]?.(undefined)
    await nextTick()
    expect(uploadApi.pending.value).toBe(false)

    // Even if campaign A emits 'ready' and resolves late, B stays 'idle' with empty restoration state.
    sessionMock.onStages[0]?.('ready')
    sessionMock.restoreCallbacks[0]?.({ assetId: 'asset-a', sha256: 'a'.repeat(64) })
    await pendingRestore
    await nextTick()

    expect(uploadApi.stage.value).toBe('idle')
    expect(uploadApi.pending.value).toBe(false)
    expect(uploadApi.restored.value).toBeUndefined()
    expect(uploadApi.restoredScope.value).toBe('')
    scope.stop()
  })

  it('ignores stale A callbacks and pending reset even across A -> B -> A session recreation', async () => {
    sessionMock.onStages.length = 0
    sessionMock.onProgresses.length = 0
    sessionMock.restoreCallbacks.length = 0
    const campaignId = ref('campaign-a')
    let uploadApi!: ReturnType<typeof useDriveUpload>
    const scope = effectScope()
    scope.run(() => {
      uploadApi = useDriveUpload(() => `asset:${campaignId.value}`)
    })

    // First A session starts restoring, then switches A -> B -> back to A (new session).
    const firstRestore = uploadApi.resumeVerification(true)
    campaignId.value = 'campaign-b'
    await nextTick()
    sessionMock.restoreCallbacks[1]?.(undefined)
    await nextTick()

    campaignId.value = 'campaign-a'
    await nextTick()
    // Second A session is actively restoring now.
    expect(uploadApi.pending.value).toBe(true)

    // Stale first A restore emits stage, progress, and resolves while second A restore is still active.
    sessionMock.onStages[0]?.('ready')
    sessionMock.onProgresses[0]?.({ loaded: 10, percent: 1, total: 10 })
    sessionMock.restoreCallbacks[0]?.({ assetId: 'stale-a', sha256: 'a'.repeat(64) })
    await firstRestore
    await nextTick()

    expect(uploadApi.pending.value).toBe(true)
    expect(uploadApi.stage.value).toBe('idle')
    expect(uploadApi.progress.value).toBeUndefined()
    expect(uploadApi.restored.value).toBeUndefined()

    sessionMock.restoreCallbacks[2]?.(undefined)
    await nextTick()
    expect(uploadApi.pending.value).toBe(false)
    scope.stop()
  })
})
