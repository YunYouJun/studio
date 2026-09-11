import type { StudioDriveUploadIntent, StudioDriveUploadProgress, StudioDriveUploadStage, StudioDriveUploadTransport, StudioDriveVerifiedUpload } from '../../shared/drive-upload'
import { STUDIO_DRIVE_SMALL_FILE_MAX_BYTES } from '../../config/drive-upload'

/** Keeps one in-memory attempt through retries; never persists temporary credentials. */
export function createDriveUploadSession(transport: StudioDriveUploadTransport, onStage: (stage: StudioDriveUploadStage) => void, onProgress: (progress: StudioDriveUploadProgress) => void) {
  let attempt: { file: File, key: string, intent?: StudioDriveUploadIntent, transferred?: boolean, result?: StudioDriveVerifiedUpload } | undefined
  let running = false
  return async (file: File, expectedSha256?: string) => {
    if (running)
      throw new Error('已有上传正在进行，请等待完成。')
    if (file.size > STUDIO_DRIVE_SMALL_FILE_MAX_BYTES)
      throw new Error('当前网页上传支持小于 128 MiB 的文件。大视频请通过 Drive 维护导入并关联验收后的素材 ID；无需压缩投稿母版。')
    if (!attempt || attempt.file !== file)
      attempt = { file, key: crypto.randomUUID() }
    running = true
    try {
      if (!attempt.intent) {
        onStage('reserving')
        attempt.intent = await transport.reserve(file, `studio-reserve-${attempt.key}`)
      }
      if (!attempt.transferred && !attempt.result) {
        if (Date.parse(attempt.intent.capability.expiresAt) <= Date.now())
          throw new Error('上传授权已过期，请重新选择文件以创建新上传。')
        onStage('uploading')
        await transport.transfer(file, attempt.intent, onProgress)
        attempt.transferred = true
      }
      if (!attempt.result) {
        onStage('verifying')
        attempt.result = await transport.complete(attempt.intent.uploadId, `studio-complete-${attempt.key}`)
      }
      if (expectedSha256 && attempt.result.sha256.toLowerCase() !== expectedSha256.toLowerCase())
        throw new Error('Drive 校验值与预期 SHA-256 不一致，请核对原文件。')
      onStage('ready')
      return attempt.result
    }
    finally {
      running = false
    }
  }
}
