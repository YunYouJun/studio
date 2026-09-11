import type {
  StudioDriveUploadIntent,
  StudioDriveUploadProgress,
  StudioDriveUploadStage,
  StudioDriveVerifiedUpload,
} from '../../shared/drive-upload'
import { $fetch } from 'ofetch'
import { shallowRef } from 'vue'
import { getApiErrorMessage } from '../utils/api-errors'
import { createDriveUploadSession } from '../utils/drive-upload-session'

/** Reserves, transfers and verifies with retry state scoped to this form. */
export function useDriveUpload() {
  const errorMessage = shallowRef('')
  const pending = shallowRef(false)
  const progress = shallowRef<StudioDriveUploadProgress>()
  const stage = shallowRef<StudioDriveUploadStage>('idle')
  const session = createDriveUploadSession({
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
      const credential = intent.capability.credentials
      const cos = new COS({
        ExpiredTime: credential.expiredTime,
        SecretId: credential.tmpSecretId,
        SecretKey: credential.tmpSecretKey,
        SecurityToken: credential.securityToken,
        StartTime: credential.startTime,
      })
      await cos.uploadFile({
        Body: file,
        Bucket: credential.bucket,
        ContentType: studioUploadContentType(file),
        Key: intent.capability.stagingKey,
        Region: credential.region,
        onProgress,
      })
    },
    complete(uploadId, idempotencyKey) {
      return $fetch<StudioDriveVerifiedUpload>(`/api/drive/uploads/${encodeURIComponent(uploadId)}/complete`, {
        headers: { 'idempotency-key': idempotencyKey },
        method: 'POST',
      })
    },
  }, value => stage.value = value, value => progress.value = value)

  async function upload(file: File, expectedSha256?: string): Promise<StudioDriveVerifiedUpload | undefined> {
    if (pending.value)
      return undefined
    pending.value = true
    errorMessage.value = ''
    try {
      return await session(file, expectedSha256)
    }
    catch (error) {
      errorMessage.value = getApiErrorMessage(error)
      return undefined
    }
    finally {
      pending.value = false
    }
  }
  return { errorMessage, pending, progress, stage, upload }
}

/** Supplies safe MIME values for browser formats that often omit `File.type`. */
export function studioUploadContentType(file: Pick<File, 'name' | 'type'>): string {
  if (file.type)
    return file.type.toLowerCase()
  const extension = file.name.split('.').pop()?.toLowerCase()
  const audioTypes: Record<string, string> = { mp4: 'video/mp4', mov: 'video/quicktime', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm' }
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
