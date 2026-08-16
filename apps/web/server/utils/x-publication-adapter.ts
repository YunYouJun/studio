import type { Campaign, Publication } from '@yunyoujun/studio-core'
import type { StudioDriveConsumerClient } from './drive-consumer-client'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { buildXPublicationText, isXPublicationTextValid } from '@yunyoujun/studio-core'

const X_API_ORIGIN = 'https://api.x.com'
const X_GIF_MAX_BYTES = 15 * 1024 * 1024
const X_MEDIA_CHUNK_BYTES = 4 * 1024 * 1024

interface XApiMediaData {
  id?: string
  processing_info?: {
    check_after_secs?: number
    error?: { code?: number, message?: string }
    state?: 'failed' | 'in_progress' | 'pending' | 'succeeded'
  }
}

interface XApiMediaResponse {
  data?: XApiMediaData
}

export interface XPublicationAdapterConfiguration {
  clientId: string
  clientSecret: string
  refreshToken: string
}

export interface XPublicationAdapterResult {
  contentId: string
  publishedAt: string
  url: string
}

export class XPublicationAdapterError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly outcome: 'failed' | 'unknown' = 'failed',
  ) {
    super(message)
    this.name = 'XPublicationAdapterError'
  }
}

export function isXPublicationAdapterConfigured(config: XPublicationAdapterConfiguration): boolean {
  return Boolean(config.clientId.trim() && config.clientSecret.trim() && config.refreshToken.trim())
}

export function createXPublicationAdapter(input: {
  config: XPublicationAdapterConfiguration
  drive: StudioDriveConsumerClient
  fetch?: typeof globalThis.fetch
  now?: () => Date
}) {
  const fetch = input.fetch ?? globalThis.fetch.bind(globalThis)
  const now = input.now ?? (() => new Date())

  return {
    async publish(campaign: Campaign, publication: Publication): Promise<XPublicationAdapterResult> {
      if (!publication.pack || publication.platform !== 'x')
        throw new XPublicationAdapterError('PACK_INVALID', 'X publication pack is missing')
      const text = buildXPublicationText(publication.pack)
      if (!isXPublicationTextValid(text))
        throw new XPublicationAdapterError('TEXT_INVALID', 'X publication text exceeds the 280 weighted character limit')
      if (publication.pack.assetIds.length > 1)
        throw new XPublicationAdapterError('MEDIA_INVALID', 'X Adapter currently accepts one GIF or a text-only post')

      const accessToken = await refreshXAccessToken(fetch, input.config)
      const mediaIds: string[] = []
      const assetId = publication.pack.assetIds[0]
      if (assetId) {
        const asset = campaign.assets.find(candidate => candidate.assetId === assetId)
        if (!asset?.sha256)
          throw new XPublicationAdapterError('MEDIA_INVALID', 'Pinned X media is missing its SHA-256')
        const media = await downloadPinnedGif(fetch, input.drive, assetId, asset.sha256)
        mediaIds.push(await uploadGif(fetch, accessToken, media))
      }

      const response = await createPost(fetch, accessToken, text, mediaIds)
      const publishedAt = now().toISOString()
      return {
        contentId: response.id,
        publishedAt,
        url: `https://x.com/i/web/status/${response.id}`,
      }
    },
  }
}

async function refreshXAccessToken(fetch: typeof globalThis.fetch, config: XPublicationAdapterConfiguration): Promise<string> {
  if (!isXPublicationAdapterConfigured(config))
    throw new XPublicationAdapterError('AUTH_NOT_CONFIGURED', 'X OAuth 2.0 credentials are not configured')
  let response: Response
  try {
    response = await fetch(`${X_API_ORIGIN}/2/oauth2/token`, {
      body: new URLSearchParams({
        client_id: config.clientId,
        grant_type: 'refresh_token',
        refresh_token: config.refreshToken,
      }),
      headers: {
        'authorization': `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
    })
  }
  catch {
    throw new XPublicationAdapterError('AUTH_UNAVAILABLE', 'X OAuth token endpoint is unavailable')
  }
  const payload = await response.json().catch(() => undefined) as { access_token?: unknown } | undefined
  if (!response.ok || typeof payload?.access_token !== 'string' || !payload.access_token)
    throw new XPublicationAdapterError('AUTH_REJECTED', `X OAuth token refresh was rejected (${response.status})`)
  return payload.access_token
}

async function downloadPinnedGif(
  fetch: typeof globalThis.fetch,
  drive: StudioDriveConsumerClient,
  assetId: string,
  expectedSha256: string,
): Promise<Uint8Array> {
  const capability = await drive.getDownload(assetId)
  let response: Response
  try {
    response = await fetch(capability.url, { signal: AbortSignal.timeout(30_000) })
  }
  catch {
    throw new XPublicationAdapterError('MEDIA_DOWNLOAD_FAILED', 'Drive media download is unavailable')
  }
  if (!response.ok)
    throw new XPublicationAdapterError('MEDIA_DOWNLOAD_FAILED', `Drive media download failed (${response.status})`)
  const contentType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
  if (contentType !== 'image/gif')
    throw new XPublicationAdapterError('MEDIA_TYPE_INVALID', `X media must be image/gif, received ${contentType || 'unknown'}`)
  const media = new Uint8Array(await response.arrayBuffer())
  if (media.byteLength === 0 || media.byteLength > X_GIF_MAX_BYTES)
    throw new XPublicationAdapterError('MEDIA_SIZE_INVALID', `X GIF must be between 1 byte and ${X_GIF_MAX_BYTES} bytes`)
  const actualSha256 = createHash('sha256').update(media).digest('hex')
  if (actualSha256 !== expectedSha256.toLowerCase())
    throw new XPublicationAdapterError('MEDIA_HASH_MISMATCH', 'Drive media bytes do not match the approved Campaign SHA-256')
  return media
}

async function uploadGif(fetch: typeof globalThis.fetch, accessToken: string, media: Uint8Array): Promise<string> {
  const initialized = await xMediaRequest(fetch, accessToken, formData({
    command: 'INIT',
    media_category: 'tweet_gif',
    media_type: 'image/gif',
    total_bytes: String(media.byteLength),
  }))
  const mediaId = initialized.data?.id
  if (!mediaId)
    throw new XPublicationAdapterError('MEDIA_INIT_INVALID', 'X media initialization returned no media ID')

  for (let offset = 0, segmentIndex = 0; offset < media.byteLength; offset += X_MEDIA_CHUNK_BYTES, segmentIndex++) {
    const chunk = media.slice(offset, Math.min(media.byteLength, offset + X_MEDIA_CHUNK_BYTES))
    const body = formData({
      command: 'APPEND',
      media_id: mediaId,
      segment_index: String(segmentIndex),
    })
    body.append('media', new Blob([chunk], { type: 'image/gif' }), `segment-${segmentIndex}.gif`)
    await xMediaRequest(fetch, accessToken, body, true)
  }

  let finalized = await xMediaRequest(fetch, accessToken, formData({ command: 'FINALIZE', media_id: mediaId }))
  for (let attempt = 0; finalized.data?.processing_info && finalized.data.processing_info.state !== 'succeeded'; attempt++) {
    const processing = finalized.data.processing_info
    if (processing.state === 'failed') {
      throw new XPublicationAdapterError(
        'MEDIA_PROCESSING_FAILED',
        processing.error?.message || 'X media processing failed',
      )
    }
    if (attempt >= 12)
      throw new XPublicationAdapterError('MEDIA_PROCESSING_TIMEOUT', 'X media processing did not finish in time')
    const delayMs = Math.min(Math.max(processing.check_after_secs ?? 1, 1), 5) * 1000
    await new Promise(resolve => setTimeout(resolve, delayMs))
    const statusUrl = `${X_API_ORIGIN}/2/media/upload?command=STATUS&media_id=${encodeURIComponent(mediaId)}`
    finalized = await xJsonRequest(fetch, accessToken, statusUrl, { method: 'GET' }, false)
  }
  return mediaId
}

async function createPost(
  fetch: typeof globalThis.fetch,
  accessToken: string,
  text: string,
  mediaIds: string[],
): Promise<{ id: string }> {
  let response: Response
  try {
    response = await fetch(`${X_API_ORIGIN}/2/tweets`, {
      body: JSON.stringify({ text, ...(mediaIds.length ? { media: { media_ids: mediaIds } } : {}) }),
      headers: {
        'authorization': `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      method: 'POST',
      signal: AbortSignal.timeout(20_000),
    })
  }
  catch {
    throw new XPublicationAdapterError(
      'POST_RESULT_UNKNOWN',
      'X create-post request ended without a definitive response; reconcile the account timeline before any retry',
      'unknown',
    )
  }
  const payload = await response.json().catch(() => undefined) as { data?: { id?: unknown } } | undefined
  if (!response.ok)
    throw new XPublicationAdapterError('POST_REJECTED', `X rejected the post (${response.status})`)
  if (typeof payload?.data?.id !== 'string' || !/^\d+$/u.test(payload.data.id)) {
    throw new XPublicationAdapterError(
      'POST_RESULT_UNKNOWN',
      'X accepted the request but returned no valid post ID; reconcile the account timeline before any retry',
      'unknown',
    )
  }
  return { id: payload.data.id }
}

function formData(fields: Record<string, string>): FormData {
  const body = new FormData()
  for (const [key, value] of Object.entries(fields))
    body.append(key, value)
  return body
}

async function xMediaRequest(
  fetch: typeof globalThis.fetch,
  accessToken: string,
  body: FormData,
  emptyResponseAllowed = false,
): Promise<XApiMediaResponse> {
  return xJsonRequest(fetch, accessToken, `${X_API_ORIGIN}/2/media/upload`, { body, method: 'POST' }, emptyResponseAllowed)
}

async function xJsonRequest(
  fetch: typeof globalThis.fetch,
  accessToken: string,
  url: string,
  init: RequestInit,
  emptyResponseAllowed: boolean,
): Promise<XApiMediaResponse> {
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      headers: { authorization: `Bearer ${accessToken}`, ...init.headers },
      signal: AbortSignal.timeout(20_000),
    })
  }
  catch {
    throw new XPublicationAdapterError('MEDIA_UPLOAD_UNAVAILABLE', 'X media upload endpoint is unavailable')
  }
  if (!response.ok)
    throw new XPublicationAdapterError('MEDIA_UPLOAD_REJECTED', `X rejected media upload (${response.status})`)
  if (emptyResponseAllowed && response.status === 204)
    return {}
  const payload = await response.json().catch(() => undefined) as XApiMediaResponse | undefined
  if (!payload)
    throw new XPublicationAdapterError('MEDIA_RESPONSE_INVALID', 'X media upload returned an invalid response')
  return payload
}
