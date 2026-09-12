import type { StudioDriveUploadCheckpoint, StudioDriveUploadCheckpointStore, StudioDriveUploadIntent, StudioDriveUploadProgress, StudioDriveUploadStage, StudioDriveUploadTransport, StudioDriveVerifiedUpload } from '../../shared/drive-upload'
import { STUDIO_DRIVE_MAX_UPLOAD_BYTES } from '../../config/drive-upload'

/** One resumable reservation per form; all credentials stay in memory. */
export function createDriveUploadSession(transport: StudioDriveUploadTransport, onStage: (stage: StudioDriveUploadStage) => void, onProgress: (progress: StudioDriveUploadProgress) => void, checkpoint?: StudioDriveUploadCheckpointStore) {
  let attempt: { metadata: StudioDriveUploadCheckpoint, intent?: StudioDriveUploadIntent, result?: StudioDriveVerifiedUpload } | undefined
  let running = false

  async function finish(expectedSha256?: string, passive = false) {
    if (!attempt)
      return undefined
    if (!attempt.result) {
      onStage('verifying')
      let result = passive && transport.status
        ? await transport.status(attempt.metadata.uploadId)
        : await transport.complete(attempt.metadata.uploadId, `studio-complete-${attempt.metadata.key}`)
      for (let poll = 0; 'status' in result && result.status === 'verifying' && poll < 120; poll++) {
        if (!transport.status)
          throw new Error('后台验收仍在进行，请稍后继续。')
        await (transport.wait?.() ?? new Promise(resolve => setTimeout(resolve, Math.min(15_000, 3000 + poll * 1000))))
        result = await transport.status(attempt.metadata.uploadId)
      }
      if ('status' in result) {
        if (result.status !== 'ready' || !result.receipt)
          throw new Error(result.status === 'failed' ? `后台验收失败（${result.errorCode ?? '未知错误'}）。${result.retryable === false ? '请清除恢复记录并检查原文件。' : '可手动重试验收。'}` : result.status === 'expired' ? '上传任务已过期，请重新选择文件。' : result.status === 'uploading' ? '上传已结束，点击继续验收。' : '后台验收仍在进行，可稍后继续查看。')
        attempt.result = result.receipt
      }
      else {
        attempt.result = result
      }
    }
    if (expectedSha256 && attempt.result.sha256.toLowerCase() !== expectedSha256.toLowerCase())
      throw new Error('Drive 校验值与预期 SHA-256 不一致，请核对原文件。')
    checkpoint?.clear()
    onStage('ready')
    return attempt.result
  }

  async function upload(file: File, expectedSha256?: string) {
    if (running)
      throw new Error('已有上传正在进行，请等待完成。')
    if (!file.size || file.size > STUDIO_DRIVE_MAX_UPLOAD_BYTES)
      throw new Error('文件大小不符合 COS 单对象限制。')
    running = true
    try {
      if (attempt?.result && (attempt.metadata.name !== file.name || attempt.metadata.bytes !== file.size || attempt.metadata.lastModified !== file.lastModified))
        attempt = undefined
      if (!attempt) {
        const saved = checkpoint?.read()
        if (saved && (saved.name !== file.name || saved.bytes !== file.size || (saved.lastModified !== undefined && saved.lastModified !== file.lastModified)))
          throw new Error('请重新选择原文件以恢复上传，或先清除本地恢复记录。')
        attempt = { metadata: saved ?? { uploadId: '', key: crypto.randomUUID(), name: file.name, bytes: file.size, lastModified: file.lastModified, savedAt: Date.now(), stage: 'reserving' } }
      }
      const metadata = attempt.metadata
      if (metadata.name !== file.name || metadata.bytes !== file.size || (metadata.lastModified !== undefined && metadata.lastModified !== file.lastModified))
        throw new Error('请重新选择原文件以继续上传。')
      if (!metadata.uploadId) {
        onStage('reserving')
        checkpoint?.write(metadata)
        attempt.intent = await transport.reserve(file, `studio-reserve-${metadata.key}`)
        metadata.uploadId = attempt.intent.uploadId
        metadata.stage = 'uploading'
        checkpoint?.write(metadata)
      }
      if (metadata.stage === 'uploading' && !attempt.result) {
        if (!attempt.intent || Date.parse(attempt.intent.capability.expiresAt) <= Date.now()) {
          if (!transport.renew)
            throw new Error('上传授权已过期，请重新选择文件。')
          attempt.intent = await transport.renew(metadata.uploadId)
        }
        if (attempt.intent.uploadId !== metadata.uploadId)
          throw new Error('续签返回的上传任务不匹配。')
        onStage('uploading')
        await transport.transfer(file, attempt.intent, (progress) => {
          onProgress(progress)
          if (Date.now() - metadata.savedAt >= 60_000) {
            metadata.savedAt = Date.now()
            checkpoint?.write(metadata)
          }
        })
        metadata.stage = 'verifying'
        metadata.savedAt = Date.now()
        checkpoint?.write(metadata)
      }
      return await finish(expectedSha256)
    }
    finally {
      running = false
    }
  }

  async function restore(retry = false) {
    if (running)
      return undefined
    const saved = checkpoint?.read()
    if (!saved || saved.stage === 'uploading' || saved.stage === 'reserving')
      return undefined
    attempt = { metadata: saved }
    running = true
    try {
      return await finish(undefined, !retry)
    }
    finally {
      running = false
    }
  }
  function forget() {
    if (running)
      return
    checkpoint?.clear()
    attempt = undefined
    onStage('idle')
  }
  return Object.assign(upload, { restore, forget })
}
