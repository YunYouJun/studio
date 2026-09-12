import type { StudioDriveUploadCheckpoint } from '../../shared/drive-upload'

/** One bounded metadata record per form; browser storage is optional and untrusted. */
export function driveUploadCheckpoint(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, key: string) {
  return {
    read(): StudioDriveUploadCheckpoint | undefined {
      try {
        const value = JSON.parse(storage.getItem(key) ?? 'null')
        if (value && typeof value.uploadId === 'string' && (/^[\w-]{1,160}$/u.test(value.uploadId) || (value.stage === 'reserving' && value.uploadId === ''))
          && typeof value.key === 'string' && /^[\w-]{1,80}$/u.test(value.key)
          && typeof value.name === 'string' && value.name.length <= 255
          && Number.isSafeInteger(value.bytes) && value.bytes > 0
          && Number.isFinite(value.savedAt) && value.savedAt <= Date.now() && Date.now() - value.savedAt < 7 * 86400_000) {
          return { uploadId: value.uploadId, key: value.key, name: value.name, bytes: value.bytes, savedAt: value.savedAt, stage: value.stage === 'reserving' ? 'reserving' : value.stage === 'uploading' ? 'uploading' : 'verifying', lastModified: Number.isFinite(value.lastModified) ? value.lastModified : undefined }
        }
        storage.removeItem(key)
      }
      catch {}
    },
    write(value: StudioDriveUploadCheckpoint): void {
      try {
        const { uploadId, key: attemptKey, name, bytes, savedAt, stage, lastModified } = value
        storage.setItem(key, JSON.stringify({ uploadId, key: attemptKey, name, bytes, savedAt, stage, lastModified }))
      }
      catch {}
    },
    clear(): void {
      try {
        storage.removeItem(key)
      }
      catch {}
    },
  }
}
