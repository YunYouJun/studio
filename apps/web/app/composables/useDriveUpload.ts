import type {
  StudioDriveUploadIntent,
  StudioDriveUploadProgress,
  StudioDriveUploadStage,
  StudioDriveUploadStatus,
  StudioDriveUploadTransport,
  StudioDriveVerifiedUpload,
} from '../../shared/drive-upload'
import { $fetch } from 'ofetch'
import { computed, onMounted, onScopeDispose, shallowRef, watch } from 'vue'
import { getApiErrorMessage } from '../utils/api-errors'
import { driveUploadCheckpoint } from '../utils/drive-upload-checkpoint'
import { createDriveUploadSession } from '../utils/drive-upload-session'
import { useStudioUser } from './useStudioUser'

/** Reserves, transfers and verifies with retry state scoped to this form. */
export function useDriveUpload(scope: () => string) {
  const { user } = useStudioUser()
  const errorMessage = shallowRef('')
  const uploading = shallowRef(false)
  const activeRestoreOpId = shallowRef(0)
  const restored = shallowRef<StudioDriveVerifiedUpload>()
  const restoredScope = shallowRef('')
  const recoveryName = shallowRef('')
  const cancellation = new AbortController()
  onScopeDispose(() => cancellation.abort())
  const progress = shallowRef<StudioDriveUploadProgress>()
  const stage = shallowRef<StudioDriveUploadStage>('idle')
  const activeScopeKey = computed(() => `studio-upload:${user.value?.uid ?? ''}:${scope()}`)
  const pending = computed(() => uploading.value || activeRestoreOpId.value !== 0)
  async function renew(uploadId: string) {
    return $fetch<StudioDriveUploadIntent>(`/api/drive/uploads/${encodeURIComponent(uploadId)}/renew`, { method: 'POST' })
  }
  const transport: StudioDriveUploadTransport = {
    renew,
    status: uploadId => $fetch<StudioDriveUploadStatus>(`/api/drive/uploads/${encodeURIComponent(uploadId)}`, { signal: cancellation.signal }),
    async wait() {
      do {
        await new Promise<void>((resolve, reject) => {
          let timer: ReturnType<typeof setTimeout> | undefined
          const abort = () => {
            clearTimeout(timer)
            reject(new Error('页面已关闭，后台验收继续。'))
          }
          timer = setTimeout(() => {
            cancellation.signal.removeEventListener('abort', abort)
            resolve()
          }, 10_000)
          if (cancellation.signal.aborted)
            abort()
          else
            cancellation.signal.addEventListener('abort', abort, { once: true })
        })
      } while (document.visibilityState === 'hidden')
    },
    reserve(file, idempotencyKey) {
      progress.value = undefined
      return $fetch<StudioDriveUploadIntent>('/api/drive/uploads', {
        body: { bytes: file.size, contentType: studioUploadContentType(file), name: file.name, parentId: null },
        headers: { 'idempotency-key': idempotencyKey },
        method: 'POST',
      })
    },
    async transfer(file, intent, onProgress) {
      const { default: COS } = await import('cos-js-sdk-v5')
      let current = intent
      let authorizationError: unknown
      const credential = intent.capability.credentials
      const cos = new COS({
        FileParallelLimit: 1,
        ChunkParallelLimit: 2,
        getAuthorization(_options, callback) {
          void (async () => {
            if (Date.parse(current.capability.expiresAt) <= Date.now() + 60_000)
              current = await renew(intent.uploadId)
            const fresh = current.capability.credentials
            callback({ TmpSecretId: fresh.tmpSecretId, TmpSecretKey: fresh.tmpSecretKey, SecurityToken: fresh.securityToken, StartTime: fresh.startTime, ExpiredTime: fresh.expiredTime })
          })().catch((error) => {
            authorizationError = error
            callback('')
          })
        },
      })
      await cos.uploadFile({
        Body: file,
        SliceSize: 8 * 1024 * 1024,
        ChunkSize: Math.max(8 * 1024 * 1024, Math.ceil(file.size / 10000)),
        Bucket: credential.bucket,
        ContentType: studioUploadContentType(file),
        Key: intent.capability.stagingKey,
        Region: credential.region,
        onProgress,
      }).catch((error: unknown) => { throw authorizationError ?? error })
    },
    complete(uploadId, idempotencyKey) {
      return $fetch<StudioDriveUploadStatus>(`/api/drive/uploads/${encodeURIComponent(uploadId)}/verify`, {
        headers: { 'idempotency-key': idempotencyKey },
        method: 'POST',
      })
    },
  }
  let session: ReturnType<typeof createDriveUploadSession> | undefined
  let sessionScope = ''
  let nextSessionId = 0
  let activeSessionId = 0
  let activeRestoreSessionId = 0
  let recoveryEpoch = 0

  function currentSession() {
    const key = activeScopeKey.value
    if (!session || sessionScope !== key) {
      let checkpoint: ReturnType<typeof driveUploadCheckpoint> | undefined
      try {
        if ((import.meta.client || typeof window !== 'undefined') && typeof localStorage !== 'undefined' && user.value?.uid)
          checkpoint = driveUploadCheckpoint(localStorage, key)
        recoveryName.value = checkpoint?.read()?.name ?? ''
      }
      catch {}
      const createdSessionId = ++nextSessionId
      activeSessionId = createdSessionId
      activeRestoreOpId.value = 0
      activeRestoreSessionId = 0
      stage.value = 'idle'
      progress.value = undefined
      restored.value = undefined
      restoredScope.value = ''
      const guardedCheckpoint = checkpoint
        ? {
            read: () => checkpoint.read(),
            write: (value: Parameters<typeof checkpoint.write>[0]) => {
              if (activeSessionId === createdSessionId)
                checkpoint.write(value)
            },
            clear: () => {
              if (activeSessionId === createdSessionId)
                checkpoint.clear()
            },
          }
        : undefined
      session = createDriveUploadSession(
        transport,
        (value) => {
          if (activeSessionId === createdSessionId)
            stage.value = value
        },
        (value) => {
          if (activeSessionId === createdSessionId)
            progress.value = value
        },
        guardedCheckpoint,
      )
      sessionScope = key
    }
    return session
  }

  async function upload(file: File, expectedSha256?: string): Promise<StudioDriveVerifiedUpload | undefined> {
    if (pending.value)
      return undefined
    uploading.value = true
    errorMessage.value = ''
    recoveryEpoch += 1
    const activeSession = currentSession()
    recoveryName.value = file.name
    try {
      const result = await activeSession(file, expectedSha256)
      recoveryName.value = ''
      return result
    }
    catch (error) {
      errorMessage.value = getApiErrorMessage(error)
      return undefined
    }
    finally {
      uploading.value = false
    }
  }
  async function resumeVerification(retry = true) {
    const targetSession = currentSession()
    const targetSessionId = activeSessionId
    if (uploading.value || (retry && activeRestoreOpId.value !== 0 && activeRestoreSessionId === targetSessionId))
      return
    const myOpId = ++recoveryEpoch
    const activeScope = scope()
    activeRestoreOpId.value = myOpId
    activeRestoreSessionId = targetSessionId
    errorMessage.value = ''
    try {
      const result = await targetSession.restore(retry)
      if (myOpId !== recoveryEpoch || activeSessionId !== targetSessionId)
        return
      restored.value = result
      restoredScope.value = result ? activeScope : ''
    }
    catch (error) {
      if (!cancellation.signal.aborted && myOpId === recoveryEpoch && activeSessionId === targetSessionId)
        errorMessage.value = getApiErrorMessage(error)
    }
    finally {
      if (activeRestoreOpId.value === myOpId && activeRestoreSessionId === targetSessionId) {
        activeRestoreOpId.value = 0
        activeRestoreSessionId = 0
      }
    }
  }
  onMounted(() => resumeVerification(false))
  watch(() => [user.value?.uid, scope()], () => {
    currentSession()
    void resumeVerification(false)
  })
  function forget() {
    recoveryEpoch += 1
    activeRestoreOpId.value = 0
    activeRestoreSessionId = 0
    currentSession().forget()
    recoveryName.value = ''
    restored.value = undefined
    restoredScope.value = ''
    errorMessage.value = ''
  }
  return { errorMessage, pending, progress, recoveryName, restored, restoredScope, stage, upload, forget, resumeVerification }
}

/** Supplies safe MIME values for browser formats that often omit `File.type`. */
export function studioUploadContentType(file: Pick<File, 'name' | 'type'>): string {
  if (file.type)
    return file.type.toLowerCase()
  const extension = file.name.split('.').pop()?.toLowerCase()
  const audioTypes: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm' }
  if (extension && audioTypes[extension])
    return audioTypes[extension]
  if (extension === 'srt')
    return 'application/x-subrip'
  if (extension === 'vtt')
    return 'text/vtt'
  if (extension === 'json')
    return 'application/json'
  return 'application/octet-stream'
}
