import type { CampaignArchiveArtifact } from './campaign-archive'
import type { StudioDriveConsumerClient } from './drive-consumer-client'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { createError } from 'h3'

const MAX_CANONICAL_ARCHIVE_BYTES = 4 * 1024 * 1024

export async function verifyCampaignArchiveArtifact(
  drive: Pick<StudioDriveConsumerClient, 'getDownload'>,
  assetId: string,
  expected: CampaignArchiveArtifact,
  fetcher: typeof globalThis.fetch = globalThis.fetch.bind(globalThis),
): Promise<void> {
  if (expected.byteLength > MAX_CANONICAL_ARCHIVE_BYTES)
    throw createError({ statusCode: 413, statusMessage: 'Canonical campaign archive is too large' })
  const capability = await drive.getDownload(assetId)
  let response: Response
  try {
    response = await fetcher(capability.url, { signal: AbortSignal.timeout(15_000) })
  }
  catch {
    throw createError({ statusCode: 503, statusMessage: 'Campaign archive could not be read back from Drive' })
  }
  if (!response.ok)
    throw createError({ statusCode: 502, statusMessage: 'Drive rejected campaign archive verification' })
  const declaredLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CANONICAL_ARCHIVE_BYTES)
    throw createError({ statusCode: 413, statusMessage: 'Canonical campaign archive is too large' })
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.byteLength !== expected.byteLength)
    throw createError({ statusCode: 409, statusMessage: 'Drive campaign archive byte length does not match preview' })
  const actualHash = createHash('sha256').update(bytes).digest('hex')
  if (actualHash !== expected.sha256 || bytes.toString('utf8') !== expected.content)
    throw createError({ statusCode: 409, statusMessage: 'Drive campaign archive content does not match preview' })
}
