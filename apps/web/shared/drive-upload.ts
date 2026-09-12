export { STUDIO_DRIVE_MAX_UPLOAD_BYTES } from '../config/drive-upload'

export type StudioDriveUploadStage = 'idle' | 'reserving' | 'uploading' | 'verifying' | 'ready'

export interface StudioDriveUploadTransport {
  reserve: (file: File, idempotencyKey: string) => Promise<StudioDriveUploadIntent>
  transfer: (file: File, intent: StudioDriveUploadIntent, onProgress: (progress: StudioDriveUploadProgress) => void) => Promise<void>
  complete: (uploadId: string, idempotencyKey: string) => Promise<StudioDriveVerifiedUpload | StudioDriveUploadStatus>
  status?: (uploadId: string) => Promise<StudioDriveUploadStatus>
  renew?: (uploadId: string) => Promise<StudioDriveUploadIntent>
  wait?: () => Promise<void>
}

/** Temporary COS values returned only for one exact Drive staging key. */
export interface StudioDriveUploadCredentials {
  bucket: string
  expiredTime: number
  region: string
  requestId?: string
  securityToken: string
  startTime: number
  tmpSecretId: string
  tmpSecretKey: string
}

/** One short-lived direct upload intent returned through the Studio BFF. */
export interface StudioDriveUploadIntent {
  capability: {
    credentials: StudioDriveUploadCredentials
    expiresAt: string
    stagingKey: string
  }
  item: { id: string }
  uploadId: string
}

/** Authoritative Drive receipt for a verified small-file upload. */
export interface StudioDriveVerifiedUpload {
  assetId: string
  id: string
  sha256: string
}

/** Metadata accepted by Studio before it fixes the target Drive Space server-side. */
export interface StudioDriveUploadRequest {
  bytes: number
  contentType: string
  name: string
  parentId: null | string
}

/** Safe progress projected from the official COS browser SDK. */
export interface StudioDriveUploadProgress {
  loaded: number
  percent: number
  speed: number
  total: number
}

/** Recovery metadata only: never file bytes, COS paths, or temporary credentials. */
export interface StudioDriveUploadCheckpoint {
  stage?: 'reserving' | 'uploading' | 'verifying'
  lastModified?: number
  uploadId: string
  key: string
  name: string
  bytes: number
  savedAt: number
}

export interface StudioDriveUploadCheckpointStore {
  read: () => StudioDriveUploadCheckpoint | undefined
  write: (value: StudioDriveUploadCheckpoint) => void
  clear: () => void
}

/** Credential-free status of the authoritative background job. */
export interface StudioDriveUploadStatus {
  uploadId: string
  status: 'uploading' | 'verifying' | 'ready' | 'failed' | 'expired'
  expiresAt: string
  retryable?: boolean
  errorCode?: string
  receipt?: StudioDriveVerifiedUpload
}
