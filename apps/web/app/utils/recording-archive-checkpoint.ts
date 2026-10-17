import type { StudioDriveVerifiedUpload } from '../../shared/drive-upload'

function isIdentifier(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength && value.trim() === value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function verifiedUpload(value: unknown, sha256: string): StudioDriveVerifiedUpload | undefined {
  if (!isRecord(value) || !isIdentifier(value.id, 160) || !isIdentifier(value.assetId, 160)
    || typeof value.sha256 !== 'string' || value.sha256.toLowerCase() !== sha256) {
    return undefined
  }
  return { id: value.id, assetId: value.assetId, sha256 }
}

/** Retains only a verified asset reference until its recording is associated with a Campaign. */
export function recordingArchiveCheckpoint(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined,
  scope: { userUid: string, campaignId: string, recordingId: string, sha256: string },
) {
  const valid = isIdentifier(scope.userUid, 256) && isIdentifier(scope.campaignId, 96)
    && isIdentifier(scope.recordingId, 160) && /^[a-f\d]{64}$/i.test(scope.sha256)
  const identity = { userUid: scope.userUid, campaignId: scope.campaignId, recordingId: scope.recordingId, sha256: scope.sha256.toLowerCase() }
  const key = valid ? `studio-recording-archive:${Object.values(identity).map(value => encodeURIComponent(value)).join(':')}` : undefined

  function clear(): void {
    try {
      if (storage && key)
        storage.removeItem(key)
    }
    catch { /* Storage is optional; never block recording or downloading. */ }
  }

  function read(): StudioDriveVerifiedUpload | undefined {
    if (!storage || !key)
      return undefined
    try {
      const raw = storage.getItem(key)
      if (!raw)
        return undefined
      const value: unknown = JSON.parse(raw)
      if (isRecord(value) && value.schemaVersion === 1 && isRecord(value.scope)
        && value.scope.userUid === identity.userUid && value.scope.campaignId === identity.campaignId
        && value.scope.recordingId === identity.recordingId && value.scope.sha256 === identity.sha256) {
        const upload = verifiedUpload(value.upload, identity.sha256)
        if (upload)
          return upload
      }
      clear()
    }
    catch { clear() }
    return undefined
  }

  function write(upload: StudioDriveVerifiedUpload): boolean {
    const normalized = verifiedUpload(upload, identity.sha256)
    if (!storage || !key || !normalized)
      return false
    try {
      storage.setItem(key, JSON.stringify({ schemaVersion: 1, scope: identity, upload: normalized }))
      return true
    }
    catch { return false }
  }

  return { read, write, clear }
}
