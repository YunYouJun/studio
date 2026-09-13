import type {
  Campaign,
  CampaignArchiveAssetDescriptor,
  CampaignArchiveBundlePlan,
  CampaignArchiveFileDescriptor,
  CampaignArchiveHandoffDescriptor,
  CampaignArchiveHandoffInput,
  CampaignArchiveManifest,
  CampaignArchivePlatformDescriptor,
  CampaignArchiveTextFile,
  CampaignContentRef,
  PlatformId,
  PublicationPack,
} from '@yunyoujun/studio-core'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'

export interface CreateCampaignArchivePlanInput {
  archiveId: string
  archiveVersion: string
  campaign: Campaign
  contentRef: CampaignContentRef
  createdAt?: Date
  handoffs?: CampaignArchiveHandoffInput[]
  platforms?: PlatformId[]
}

export interface CampaignArchiveArtifact {
  byteLength: number
  content: string
  mediaType: 'application/json'
  name: string
  sha256: string
}

const ARCHIVE_ID_PATTERN = /^\w[\w.-]{0,159}$/u
const ARCHIVE_VERSION_PATTERN = /^\d{4}\.\d{2}\.\d{2}\.[1-9]\d*$/u
const HANDOFF_ID_PATTERN = /^[a-z\d][a-z\d-]{0,63}$/u

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function stableJson(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(item => stableJson(item)).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function textFile(path: string, content: string, mediaType = 'text/markdown'): CampaignArchiveTextFile {
  const normalizedContent = content.endsWith('\n') ? content : `${content}\n`
  return {
    byteLength: Buffer.byteLength(normalizedContent),
    content: normalizedContent,
    mediaType,
    path,
    sha256: hash(normalizedContent),
  }
}

function stringifyFrontmatter(fields: Record<string, unknown>): string {
  return Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n')
}

function renderPublicationMarkdown(platform: PlatformId, pack: PublicationPack): string {
  const frontmatter = stringifyFrontmatter({
    artifactRef: pack.artifactRef,
    assetIds: [...new Set(pack.assetIds)].sort(),
    contentHash: pack.contentHash,
    coverProjectRef: pack.coverProjectRef,
    coverText: pack.coverText,
    ctaText: pack.ctaText,
    ctaUrl: pack.ctaUrl,
    format: pack.format,
    platform,
    preparedAt: pack.preparedAt,
    schema: 'studio-publication-pack/v1',
    source: pack.source,
    sourceRevision: pack.sourceRevision,
    summary: pack.summary,
    tags: pack.tags,
    title: pack.title,
  })
  return `---\n${frontmatter}\n---\n\n# ${pack.title}\n\n${pack.body.trim()}\n`
}

function renderHandoffMarkdown(handoff: CampaignArchiveHandoffInput): string {
  const frontmatter = stringifyFrontmatter({
    assetIds: [...new Set(handoff.assetIds ?? [])].sort(),
    destinationUrl: handoff.destinationUrl,
    handoff: handoff.id,
    schema: 'studio-share-handoff/v1',
    title: handoff.title,
  })
  return `---\n${frontmatter}\n---\n\n# ${handoff.title}\n\n${handoff.body.trim()}\n`
}

function assertVerifiedDestinationUrl(handoff: CampaignArchiveHandoffInput): void {
  let url: URL
  try {
    url = new URL(handoff.destinationUrl)
  }
  catch {
    throw new Error(`Archive handoff destination URL is invalid: ${handoff.id}`)
  }
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error(`Archive handoff destination URL is invalid: ${handoff.id}`)
}

function createAssetDescriptors(campaign: Campaign, referencedAssetIds: string[]): CampaignArchiveAssetDescriptor[] {
  return [...new Set(referencedAssetIds)].sort().map((assetId) => {
    const asset = campaign.assets.find(candidate => candidate.assetId === assetId)
    if (!asset)
      throw new Error(`Archive asset is not attached to the Campaign: ${assetId}`)
    if (!asset.sha256)
      throw new Error(`Archive asset is missing an immutable SHA-256: ${assetId}`)
    return {
      assetId,
      kind: asset.kind,
      label: asset.label,
      sha256: asset.sha256.toLowerCase(),
    }
  })
}

export function createCampaignArchivePlan(input: CreateCampaignArchivePlanInput): CampaignArchiveBundlePlan {
  if (!ARCHIVE_ID_PATTERN.test(input.archiveId))
    throw new Error('Archive ID must be a safe, stable identifier')
  if (!ARCHIVE_VERSION_PATTERN.test(input.archiveVersion))
    throw new Error('Archive version must use YYYY.MM.DD.N')

  const selectedPlatforms = input.platforms ?? []
  if (new Set(selectedPlatforms).size !== selectedPlatforms.length)
    throw new Error('Archive platforms must be unique')

  const handoffs = input.handoffs ?? []
  const handoffIds = new Set<string>()
  handoffs.forEach((handoff) => {
    if (!HANDOFF_ID_PATTERN.test(handoff.id) || handoffIds.has(handoff.id))
      throw new Error(`Archive handoff ID is invalid or duplicated: ${handoff.id}`)
    if (!handoff.body.trim())
      throw new Error(`Archive handoff body is empty: ${handoff.id}`)
    assertVerifiedDestinationUrl(handoff)
    handoffIds.add(handoff.id)
  })

  const textFiles: CampaignArchiveTextFile[] = []
  const platforms: CampaignArchivePlatformDescriptor[] = [...selectedPlatforms]
    .sort((left, right) => left.localeCompare(right))
    .map((platform) => {
      const publication = input.campaign.publications.find(candidate => candidate.platform === platform)
      if (!publication?.pack)
        throw new Error(`Archive platform has no prepared publication pack: ${platform}`)
      const pack = publication.pack
      const path = `platforms/${platform}.md`
      const assetIds = [...new Set(pack.assetIds)].sort()
      textFiles.push(textFile(path, renderPublicationMarkdown(platform, pack)))
      return {
        assetIds,
        contentHash: pack.contentHash,
        path,
        platform,
        sourceRevision: pack.sourceRevision,
      }
    })

  const handoffDescriptors: CampaignArchiveHandoffDescriptor[] = [...handoffs]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((handoff) => {
      const path = `handoffs/${handoff.id}.md`
      const file = textFile(path, renderHandoffMarkdown(handoff))
      const assetIds = [...new Set(handoff.assetIds ?? [])].sort()
      textFiles.push(file)
      return {
        assetIds,
        contentHash: file.sha256,
        destinationUrl: handoff.destinationUrl,
        id: handoff.id,
        path,
      }
    })

  if (!platforms.length && !handoffDescriptors.length)
    throw new Error('Campaign archive requires at least one selected deliverable')

  const assets = createAssetDescriptors(input.campaign, [
    ...platforms.flatMap(platform => platform.assetIds),
    ...handoffDescriptors.flatMap(handoff => handoff.assetIds),
  ])
  const files: CampaignArchiveFileDescriptor[] = textFiles
    .map(({ content: _content, ...file }) => file)
    .sort((left, right) => left.path.localeCompare(right.path))
  const source = input.campaign.content
    ? {
        contentHash: input.campaign.content.contentHash,
        sourceRevision: input.campaign.content.sourceRevision,
      }
    : undefined
  const inputHash = hash(stableJson({ assets, contentRef: input.contentRef, handoffs: handoffDescriptors, platforms, source }))
  const manifest: CampaignArchiveManifest = {
    archiveId: input.archiveId,
    archiveVersion: input.archiveVersion,
    assets,
    campaignId: input.campaign.id,
    contentRef: input.contentRef,
    createdAt: (input.createdAt ?? new Date()).toISOString(),
    files,
    handoffs: handoffDescriptors,
    platforms,
    schemaVersion: 1,
    ...(source ? { source } : {}),
  }
  const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`
  const manifestFile = textFile('manifest.json', manifestJson, 'application/json')

  return {
    inputHash,
    manifest,
    manifestHash: manifestFile.sha256,
    textFiles: [...textFiles.sort((left, right) => left.path.localeCompare(right.path)), manifestFile],
  }
}

export function createCampaignArchiveArtifact(plan: CampaignArchiveBundlePlan): CampaignArchiveArtifact {
  const content = `${JSON.stringify({
    files: plan.textFiles.map(file => ({
      content: file.content,
      mediaType: file.mediaType,
      path: file.path,
      sha256: file.sha256,
    })),
    manifestHash: plan.manifestHash,
    schema: 'studio-campaign-archive/v1',
  }, null, 2)}\n`
  const sha256 = hash(content)
  return {
    byteLength: Buffer.byteLength(content),
    content,
    mediaType: 'application/json',
    name: `campaign-${plan.manifest.campaignId}-${plan.manifest.archiveVersion}-${sha256.slice(0, 16)}.archive.json`,
    sha256,
  }
}
