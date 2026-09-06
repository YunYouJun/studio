import type {
  StudioDriveUploadIntent,
  StudioDriveUploadProgress,
  StudioDriveVerifiedUpload,
} from '../../shared/drive-upload'
import { $fetch } from 'ofetch'
import { shallowRef } from 'vue'
import { getApiErrorMessage } from '../utils/api-errors'

/** Uploads one small file through Studio BFF control-plane calls and direct COS bytes. */
export function useDriveUpload() {
  const errorMessage = shallowRef('')
  const pending = shallowRef(false)
  const progress = shallowRef<StudioDriveUploadProgress>()

  async function upload(file: File, expectedSha256?: string): Promise<StudioDriveVerifiedUpload | undefined> {
    pending.value = true
    progress.value = undefined
    errorMessage.value = ''
    try {
      const intent = await $fetch<StudioDriveUploadIntent>('/api/drive/uploads', {
        body: {
          bytes: file.size,
          contentType: studioUploadContentType(file),
          name: file.name,
          parentId: null,
        },
        headers: { 'idempotency-key': `studio-reserve-${crypto.randomUUID()}` },
        method: 'POST',
      })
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
        onProgress(value) {
          progress.value = {
            loaded: value.loaded,
            percent: value.percent,
            speed: value.speed,
            total: value.total,
          }
        },
      })
      const completed = await $fetch<StudioDriveVerifiedUpload>(`/api/drive/uploads/${encodeURIComponent(intent.uploadId)}/complete`, {
        headers: { 'idempotency-key': `studio-complete-${crypto.randomUUID()}` },
        method: 'POST',
      })
      if (expectedSha256 && completed.sha256.toLowerCase() !== expectedSha256.toLowerCase())
        throw new Error('Drive returned a different authoritative SHA-256')
      return completed
    }
    catch (error) {
      errorMessage.value = getApiErrorMessage(error)
      return undefined
    }
    finally {
      pending.value = false
    }
  }

  return { errorMessage, pending, progress, upload }
}

/** Supplies safe MIME values for browser formats that often omit `File.type`. */
export function studioUploadContentType(file: Pick<File, 'name' | 'type'>): string {
  if (file.type)
    return file.type.toLowerCase()
  const extension = file.name.split('.').pop()?.toLowerCase()
  const audioTypes: Record<string, string> = { m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm' }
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
