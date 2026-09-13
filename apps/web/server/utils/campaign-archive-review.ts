import type { CampaignArchiveReview } from '../../shared/campaign-archive-review'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { createError } from 'h3'
import { z } from 'zod'
import { archiveAssetUrl } from '../../shared/campaign-archive-review'
import { campaignArchiveAssetDescriptorSchema, platformSchema } from './studio-schemas'

const digest = (text: string) => createHash('sha256').update(text).digest('hex')
const descriptor = z.object({ path: z.string(), assetIds: z.array(z.string()) })
const manifestSchema = z.object({
  assets: z.array(campaignArchiveAssetDescriptorSchema).max(100),
  files: z.array(z.object({ path: z.string(), sha256: z.string(), byteLength: z.number() })).max(200),
  platforms: z.array(descriptor.extend({ platform: platformSchema, contentHash: z.string() })),
  handoffs: z.array(descriptor.extend({ id: z.string(), contentHash: z.string(), destinationUrl: z.url() })),
})

/** Project the pinned text bundle, never a campaign's newer editable pack. */
export function createArchiveReview(manifestValue: unknown, files: { path: string, content: string }[]): CampaignArchiveReview {
  const manifest = manifestSchema.parse(manifestValue)
  if (new Set(files.map(file => file.path)).size !== files.length)
    throw createError({ statusCode: 409, statusMessage: 'Archive contains duplicate files' })
  const items = [
    ...manifest.platforms.map(item => ({ ...item, id: `platform:${item.platform}`, platform: item.platform, destinationUrl: undefined })),
    ...manifest.handoffs.map(item => ({ ...item, id: `handoff:${item.id}`, platform: undefined })),
  ].map((item) => {
    const file = files.find(file => file.path === item.path)
    const expected = manifest.files.find(file => file.path === item.path)
    if (!file || !expected || digest(file.content) !== expected.sha256 || Buffer.byteLength(file.content) !== expected.byteLength)
      throw createError({ statusCode: 409, statusMessage: 'Archive text does not match its manifest' })
    const end = file.content.indexOf('\n---\n', 4)
    if (!file.content.startsWith('---\n') || end < 0)
      throw createError({ statusCode: 409, statusMessage: 'Archive text format is invalid' })
    // Canonical frontmatter is JSON-valued, produced by renderPublicationMarkdown.
    const fields = Object.fromEntries(file.content.slice(4, end).split('\n').map((line) => {
      const colon = line.indexOf(': ')
      return [line.slice(0, colon), JSON.parse(line.slice(colon + 2))]
    }))
    const metadata = z.object({ title: z.string().min(1), summary: z.string().optional(), schema: z.string(), assetIds: z.array(z.string()) }).passthrough().parse(fields)
    const expectedSchema = item.platform ? 'studio-publication-pack/v1' : 'studio-share-handoff/v1'
    const sameAssets = [...metadata.assetIds].sort().join('\n') === [...item.assetIds].sort().join('\n')
    if (metadata.schema !== expectedSchema || !sameAssets || (item.platform && (metadata.platform !== item.platform || metadata.contentHash !== item.contentHash)))
      throw createError({ statusCode: 409, statusMessage: 'Archive publication binding changed' })
    const text = file.content.slice(end + 5)
    const heading = `\n# ${metadata.title}\n\n`
    if (!text.startsWith(heading))
      throw createError({ statusCode: 409, statusMessage: 'Archive title does not match its text' })
    return {
      id: item.id,
      platform: item.platform,
      destinationUrl: item.destinationUrl,
      title: metadata.title,
      summary: metadata.summary,
      body: text.slice(heading.length).trim(),
      contentHash: item.contentHash,
      assets: item.assetIds.map((id) => {
        const asset = manifest.assets.find(asset => asset.assetId === id)
        if (!asset)
          throw createError({ statusCode: 409, statusMessage: 'Archive media binding is missing' })
        return { ...asset, url: archiveAssetUrl(asset.assetId, asset.sha256) }
      }),
    }
  })
  if (!items.length)
    throw createError({ statusCode: 409, statusMessage: 'Archive has no content to review' })
  return { items }
}
