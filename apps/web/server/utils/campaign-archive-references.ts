import type { CampaignArchiveRecord } from '@yunyoujun/studio-core'
import type { StudioDriveConsumerClient } from './drive-consumer-client'
import { createHash } from 'node:crypto'
import { createError } from 'h3'
import { z } from 'zod'
import { archiveAssetUrl } from '../../shared/campaign-archive-review'
import { readBoundedStream } from './bounded-stream'
import { campaignArchiveAssetDescriptorSchema } from './studio-schemas'

/** Reads only the small canonical text bundle; media stay in COS. */
export async function readArchiveBundle(drive: Pick<StudioDriveConsumerClient, 'getDownload'>, archive: Pick<CampaignArchiveRecord, 'archiveId' | 'campaignId' | 'bundleAssetId' | 'bundleSha256' | 'manifestHash'>, fetcher: typeof fetch = fetch) {
  const capability = await drive.getDownload(archive.bundleAssetId, archive.bundleSha256)
  const response = await fetcher(capability.url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok || !response.body)
    throw createError({ statusCode: 502, statusMessage: 'Archive manifest could not be read' })
  const bytes = await readBoundedStream(response.body, 4 * 1024 * 1024)
  if (createHash('sha256').update(bytes).digest('hex') !== archive.bundleSha256)
    throw createError({ statusCode: 409, statusMessage: 'Archive bundle hash changed' })
  const bundle = z.object({ files: z.array(z.object({ path: z.string(), content: z.string() })).max(200) }).parse(JSON.parse(new TextDecoder().decode(bytes)))
  const manifest = bundle.files.find(file => file.path === 'manifest.json')
  if (!manifest || createHash('sha256').update(manifest.content).digest('hex') !== archive.manifestHash)
    throw createError({ statusCode: 409, statusMessage: 'Archive manifest hash changed' })
  const parsed = z.object({ archiveId: z.literal(archive.archiveId), campaignId: z.literal(archive.campaignId), assets: z.array(campaignArchiveAssetDescriptorSchema).max(100) }).passthrough().parse(JSON.parse(manifest.content))
  return { manifest: parsed, files: bundle.files }
}

export async function readArchiveReferences(drive: Pick<StudioDriveConsumerClient, 'getDownload'>, archive: Pick<CampaignArchiveRecord, 'archiveId' | 'campaignId' | 'bundleAssetId' | 'bundleSha256' | 'manifestHash'>, fetcher: typeof fetch = fetch) {
  const { manifest } = await readArchiveBundle(drive, archive, fetcher)
  return { manifestUrl: archiveAssetUrl(archive.bundleAssetId, archive.bundleSha256), assets: manifest.assets.map(asset => ({ ...asset, url: archiveAssetUrl(asset.assetId, asset.sha256) })) }
}
