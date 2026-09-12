import type {
  StudioDriveUploadIntent,
  StudioDriveUploadRequest,
  StudioDriveUploadStatus,
  StudioDriveVerifiedUpload,
} from '../../shared/drive-upload'
import { createError } from 'h3'

interface DriveProblem {
  code?: string
  message?: string
  requestId?: string
  retryable?: boolean
  status?: number
}

export interface StudioDriveDownloadCapability {
  contentDisposition: string
  expiresAt: string
  url: string
}

export interface StudioDriveGeneratedArtifact {
  errorCode?: string
  id: string
  requestedFilename: string
  resultBytes?: number
  resultItemId?: string
  resultSha256?: string
  status: 'cleaned' | 'cleaning' | 'failed' | 'pending' | 'ready' | 'running'
  updatedAt: string
}

/** Narrow server-only Drive consumer used by Studio's reserve/complete BFF routes. */
export interface StudioDriveConsumerClient {
  getUploadStatus: (uploadId: string) => Promise<StudioDriveUploadStatus>
  renewUpload: (uploadId: string) => Promise<StudioDriveUploadIntent>
  verifyUpload: (uploadId: string, idempotencyKey: string) => Promise<StudioDriveUploadStatus>
  completeUpload: (uploadId: string, idempotencyKey: string) => Promise<StudioDriveVerifiedUpload>
  cleanupGeneratedArtifact: (input: {
    manifestHash: string
    requestedFilename: string
    sourceItemId: string
    sourceSha256: string
  }) => Promise<{ artifact: StudioDriveGeneratedArtifact }>
  createUpload: (input: StudioDriveUploadRequest, idempotencyKey: string) => Promise<StudioDriveUploadIntent>
  getDownload: (assetId: string, expectedSha256?: string) => Promise<StudioDriveDownloadCapability>
  getGeneratedArtifact: (artifactId: string) => Promise<{ artifact: StudioDriveGeneratedArtifact }>
  getGeneratedArtifactDownload: (artifactId: string) => Promise<StudioDriveDownloadCapability>
  requestGeneratedArtifact: (input: {
    manifestHash: string
    requestedFilename: string
    sourceItemId: string
    sourceSha256: string
  }) => Promise<{ artifact: StudioDriveGeneratedArtifact }>
  retryGeneratedArtifact: (artifactId: string) => Promise<{ artifact: StudioDriveGeneratedArtifact }>
}

/** Creates the transport with an injectable fetch for deterministic contract tests. */
export function createStudioDriveConsumerClient(input: {
  apiBase: string
  bearerToken: string
  delegatedUserId: string
  fetch?: typeof globalThis.fetch
  spaceId: string
}): StudioDriveConsumerClient {
  const apiBase = input.apiBase.replace(/\/$/u, '')
  const fetch = input.fetch ?? globalThis.fetch.bind(globalThis)
  if (!/^https:\/\//u.test(apiBase) || !/^[a-z0-9][\w.-]{0,127}\.[\w-]{32,256}$/u.test(input.bearerToken))
    throw createError({ statusCode: 503, statusMessage: 'Studio Drive consumer is not configured' })
  if (!/^[a-z0-9][\w.-]{0,127}$/iu.test(input.delegatedUserId) || !/^[a-z0-9][\w.-]{0,127}$/iu.test(input.spaceId))
    throw createError({ statusCode: 403, statusMessage: 'Studio Drive scope is invalid' })

  async function request<Result>(path: string, init: RequestInit): Promise<Result> {
    let response: Response
    try {
      response = await fetch(`${apiBase}${path}`, {
        ...init,
        headers: {
          'authorization': `Bearer ${input.bearerToken}`,
          'content-type': 'application/json',
          'x-drive-delegated-user-id': input.delegatedUserId,
          ...init.headers,
        },
        signal: AbortSignal.timeout(15_000),
      })
    }
    catch {
      throw createError({ statusCode: 503, statusMessage: 'Drive upload control plane is unavailable' })
    }
    if (!response.ok)
      throw await mapDriveFailure(response)
    return response.json() as Promise<Result>
  }

  return {
    getUploadStatus(uploadId) {
      return request(`/uploads/${encodeURIComponent(uploadId)}`, { method: 'GET' })
    },
    renewUpload(uploadId) {
      return request(`/uploads/${encodeURIComponent(uploadId)}/renew`, { method: 'POST' })
    },
    verifyUpload(uploadId, idempotencyKey) {
      return request(`/uploads/${encodeURIComponent(uploadId)}/verify`, { method: 'POST', headers: { 'idempotency-key': idempotencyKey } })
    },
    cleanupGeneratedArtifact(artifact) {
      return request('/generated-artifacts/cleanup', {
        body: JSON.stringify({ ...artifact, spaceId: input.spaceId }),
        method: 'POST',
      })
    },
    completeUpload(uploadId, idempotencyKey) {
      return request(`/uploads/${encodeURIComponent(uploadId)}/complete`, {
        headers: { 'idempotency-key': idempotencyKey },
        method: 'POST',
      })
    },
    createUpload(upload, idempotencyKey) {
      return request('/uploads', {
        body: JSON.stringify({ ...upload, spaceId: input.spaceId }),
        headers: { 'idempotency-key': idempotencyKey },
        method: 'POST',
      })
    },
    getDownload(assetId, expectedSha256) {
      const query = expectedSha256 ? `?sha256=${encodeURIComponent(expectedSha256)}` : ''
      return request(`/items/${encodeURIComponent(assetId)}/download${query}`, { method: 'GET' })
    },
    getGeneratedArtifact(artifactId) {
      return request(`/generated-artifacts/${encodeURIComponent(artifactId)}`, { method: 'GET' })
    },
    getGeneratedArtifactDownload(artifactId) {
      return request(`/generated-artifacts/${encodeURIComponent(artifactId)}/download`, { method: 'GET' })
    },
    requestGeneratedArtifact(artifact) {
      return request('/generated-artifacts', {
        body: JSON.stringify({ ...artifact, spaceId: input.spaceId }),
        method: 'POST',
      })
    },
    retryGeneratedArtifact(artifactId) {
      return request(`/generated-artifacts/${encodeURIComponent(artifactId)}/retry`, { method: 'POST' })
    },
  }
}

async function mapDriveFailure(response: Response) {
  const payload = await response.json().catch(() => undefined) as unknown
  const root = isRecord(payload) ? payload : {}
  const nested = isRecord(root.data) ? root.data : root
  const envelope = isRecord(nested.error) ? nested.error : isRecord(root.error) ? root.error : nested
  const problem = isRecord(envelope) ? envelope as DriveProblem : {}
  // An upstream 401 must never masquerade as an expired Studio browser session.
  const statusCode = response.status === 401 ? 502 : response.status
  return createError({
    data: {
      code: typeof problem.code === 'string' ? problem.code : 'DRIVE_ERROR',
      origin: 'drive',
      requestId: typeof problem.requestId === 'string' ? problem.requestId : response.headers.get('x-request-id') ?? 'request-unavailable',
      retryable: problem.retryable === true,
      upstreamStatus: response.status,
    },
    statusCode,
    statusMessage: typeof problem.message === 'string' ? problem.message : typeof root.statusMessage === 'string' ? root.statusMessage : 'Drive upload request failed',
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
