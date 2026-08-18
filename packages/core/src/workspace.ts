import type {
  Campaign,
  CampaignContentDocument,
  CampaignContentSource,
  PlatformId,
  PublicationPack,
} from './types'
import type {
  CampaignControlRecord,
  CampaignPublicationControl,
  CampaignWorkspace,
  CampaignWorkspaceFiles,
} from './workspace-types'
import { PLATFORM_IDS } from './constants'
import { CAMPAIGN_WORKSPACE_SCHEMA_VERSION } from './workspace-types'

const CAMPAIGN_ID_PATTERN = /^[a-z\d][a-z\d._-]{0,95}$/u
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}T/u

export const STUDIO_CONTENT_REPOSITORY_SCHEMA_VERSION = 1 as const

type ContentDocumentMetadata = Omit<CampaignContentDocument, 'markdown'>
type PublicationPackMetadata = Omit<PublicationPack, 'body'>

interface CampaignWorkspaceManifest {
  campaignId: string
  handoffs: CampaignWorkspace['handoffs']
  publicationPacks: Array<{ pack: PublicationPackMetadata, platform: PlatformId }>
  schemaVersion: typeof CAMPAIGN_WORKSPACE_SCHEMA_VERSION
  source?: Omit<CampaignContentSource, 'brief' | 'script' | 'storyboard'> & {
    brief: ContentDocumentMetadata
    script: ContentDocumentMetadata
    storyboard: ContentDocumentMetadata
  }
  updatedAt: string
}

function assertRecord(value: unknown, label: string): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new TypeError(`${label} must be an object`)
}

function assertString(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.length)
    throw new TypeError(`${label} must be a non-empty string`)
}

function assertCampaignId(campaignId: string): void {
  if (!CAMPAIGN_ID_PATTERN.test(campaignId))
    throw new TypeError('Campaign workspace ID is not path-safe')
}

function parseJsonFile(files: CampaignWorkspaceFiles, path: string): unknown {
  const value = files[path]
  if (value === undefined)
    throw new TypeError(`Campaign workspace file is missing: ${path}`)
  try {
    return JSON.parse(value)
  }
  catch {
    throw new TypeError(`Campaign workspace file is invalid JSON: ${path}`)
  }
}

function normalizeMarkdown(value: string): string {
  return `${value.replace(/\r\n?/gu, '\n').replace(/\n*$/u, '')}\n`
}

function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value))
    return value.map(sortJsonValue)
  if (!value || typeof value !== 'object')
    return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, sortJsonValue(child)]),
  )
}

function stringifyJson(value: unknown): string {
  return `${JSON.stringify(sortJsonValue(value), null, 2)}\n`
}

export function createStudioContentRepositoryFiles(): CampaignWorkspaceFiles {
  return {
    '.gitignore': '.studio/\n',
    'studio.json': stringifyJson({
      kind: 'yunyoujun-studio-content',
      schemaVersion: STUDIO_CONTENT_REPOSITORY_SCHEMA_VERSION,
    }),
  }
}

function campaignPath(campaignId: string, file: string): string {
  assertCampaignId(campaignId)
  return `campaigns/${campaignId}/${file}`
}

function contentDocumentMetadata(document: CampaignContentDocument): ContentDocumentMetadata {
  const { markdown: _markdown, ...metadata } = document
  return metadata
}

function publicationPackMetadata(pack: PublicationPack): PublicationPackMetadata {
  const { body: _body, ...metadata } = pack
  return metadata
}

function createManifest(workspace: CampaignWorkspace): CampaignWorkspaceManifest {
  const source = workspace.source
  return {
    campaignId: workspace.campaignId,
    handoffs: workspace.handoffs,
    publicationPacks: workspace.publications.map(publication => ({
      pack: publicationPackMetadata(publication.pack),
      platform: publication.platform,
    })),
    schemaVersion: CAMPAIGN_WORKSPACE_SCHEMA_VERSION,
    ...(source
      ? {
          source: {
            ...source,
            brief: contentDocumentMetadata(source.brief),
            script: contentDocumentMetadata(source.script),
            storyboard: contentDocumentMetadata(source.storyboard),
          },
        }
      : {}),
    updatedAt: workspace.updatedAt,
  }
}

function parseManifest(value: unknown): CampaignWorkspaceManifest {
  assertRecord(value, 'Campaign workspace manifest')
  assertString(value.campaignId, 'Campaign workspace campaignId')
  assertCampaignId(value.campaignId)
  if (value.schemaVersion !== CAMPAIGN_WORKSPACE_SCHEMA_VERSION)
    throw new TypeError(`Unsupported Campaign workspace schema: ${String(value.schemaVersion)}`)
  assertString(value.updatedAt, 'Campaign workspace updatedAt')
  if (!ISO_DATE_PATTERN.test(value.updatedAt))
    throw new TypeError('Campaign workspace updatedAt must be an ISO date')
  if (!Array.isArray(value.handoffs) || !Array.isArray(value.publicationPacks))
    throw new TypeError('Campaign workspace lists are invalid')
  return value as unknown as CampaignWorkspaceManifest
}

function parseAssets(value: unknown): CampaignWorkspace['assets'] {
  if (!Array.isArray(value))
    throw new TypeError('Campaign workspace assets must be an array')
  for (const [index, asset] of value.entries()) {
    assertRecord(asset, `Campaign workspace asset ${index}`)
    assertString(asset.assetId, `Campaign workspace asset ${index} assetId`)
    assertString(asset.label, `Campaign workspace asset ${index} label`)
    if (asset.provider !== 'drive')
      throw new TypeError(`Campaign workspace asset ${index} provider must be drive`)
  }
  return value as CampaignWorkspace['assets']
}

function parsePlatform(value: unknown): PlatformId {
  if (typeof value !== 'string' || !(PLATFORM_IDS as readonly string[]).includes(value))
    throw new TypeError(`Campaign workspace platform is invalid: ${String(value)}`)
  return value as PlatformId
}

export function createCampaignWorkspace(campaign: Campaign, handoffs: CampaignWorkspace['handoffs'] = []): CampaignWorkspace {
  return {
    assets: structuredClone(campaign.assets),
    campaignId: campaign.id,
    handoffs: structuredClone(handoffs),
    publications: campaign.publications.flatMap(publication => (
      publication.pack ? [{ pack: structuredClone(publication.pack), platform: publication.platform }] : []
    )),
    schemaVersion: CAMPAIGN_WORKSPACE_SCHEMA_VERSION,
    ...(campaign.content ? { source: structuredClone(campaign.content) } : {}),
    updatedAt: campaign.updatedAt,
  }
}

export function createCampaignControlRecord(
  campaign: Campaign,
  contentRef: CampaignControlRecord['contentRef'],
): CampaignControlRecord {
  const { assets: _assets, content: _content, publications, ...control } = campaign
  return {
    ...control,
    contentRef,
    publications: publications.map(({ pack: _pack, ...publication }) => publication),
  }
}

export function composeCampaign(
  control: CampaignControlRecord,
  workspace: CampaignWorkspace,
): Campaign {
  if (control.id !== workspace.campaignId)
    throw new TypeError('Campaign control and workspace identities do not match')
  const controlPlatforms = new Set(control.publications.map(publication => publication.platform))
  const workspacePlatforms = workspace.publications.map(publication => publication.platform)
  if (
    new Set(workspacePlatforms).size !== workspacePlatforms.length
      || workspacePlatforms.some(platform => !controlPlatforms.has(platform))
  ) {
    throw new TypeError('Campaign workspace publication packs do not match its controls')
  }
  const packs = new Map(workspace.publications.map(publication => [publication.platform, publication.pack]))
  const { contentRef: _contentRef, ...campaignControl } = control
  return {
    ...campaignControl,
    assets: structuredClone(workspace.assets),
    ...(workspace.source ? { content: structuredClone(workspace.source) } : {}),
    publications: control.publications.map(publication => ({
      ...publication,
      ...(packs.get(publication.platform) ? { pack: structuredClone(packs.get(publication.platform)!) } : {}),
    })),
  }
}

export function encodeCampaignWorkspace(workspace: CampaignWorkspace): CampaignWorkspaceFiles {
  if (workspace.schemaVersion !== CAMPAIGN_WORKSPACE_SCHEMA_VERSION)
    throw new TypeError(`Unsupported Campaign workspace schema: ${String(workspace.schemaVersion)}`)
  assertCampaignId(workspace.campaignId)
  const files: CampaignWorkspaceFiles = {
    [campaignPath(workspace.campaignId, 'assets.json')]: stringifyJson(workspace.assets),
    [campaignPath(workspace.campaignId, 'campaign.json')]: stringifyJson(createManifest(workspace)),
  }
  if (workspace.source) {
    files[campaignPath(workspace.campaignId, 'brief.md')] = normalizeMarkdown(workspace.source.brief.markdown)
    files[campaignPath(workspace.campaignId, 'script.md')] = normalizeMarkdown(workspace.source.script.markdown)
    files[campaignPath(workspace.campaignId, 'storyboard.md')] = normalizeMarkdown(workspace.source.storyboard.markdown)
  }
  for (const publication of workspace.publications)
    files[campaignPath(workspace.campaignId, `platforms/${publication.platform}.md`)] = normalizeMarkdown(publication.pack.body)
  return files
}

export function decodeCampaignWorkspace(files: CampaignWorkspaceFiles, campaignId: string): CampaignWorkspace {
  assertCampaignId(campaignId)
  const manifest = parseManifest(parseJsonFile(files, campaignPath(campaignId, 'campaign.json')))
  if (manifest.campaignId !== campaignId)
    throw new TypeError('Campaign workspace manifest identity does not match its path')
  const assets = parseAssets(parseJsonFile(files, campaignPath(campaignId, 'assets.json')))
  const publications = manifest.publicationPacks.map((publication) => {
    const platform = parsePlatform(publication.platform)
    const body = files[campaignPath(campaignId, `platforms/${platform}.md`)]
    assertString(body, `Campaign workspace ${platform} body`)
    return { pack: { ...publication.pack, body: body.replace(/\n$/u, '') }, platform }
  })
  const source = manifest.source
    ? {
        ...manifest.source,
        brief: {
          ...manifest.source.brief,
          markdown: readMarkdown(files, campaignPath(campaignId, 'brief.md')),
        },
        script: {
          ...manifest.source.script,
          markdown: readMarkdown(files, campaignPath(campaignId, 'script.md')),
        },
        storyboard: {
          ...manifest.source.storyboard,
          markdown: readMarkdown(files, campaignPath(campaignId, 'storyboard.md')),
        },
      } as CampaignContentSource
    : undefined
  return {
    assets,
    campaignId,
    handoffs: structuredClone(manifest.handoffs),
    publications,
    schemaVersion: CAMPAIGN_WORKSPACE_SCHEMA_VERSION,
    ...(source ? { source } : {}),
    updatedAt: manifest.updatedAt,
  }
}

function readMarkdown(files: CampaignWorkspaceFiles, path: string): string {
  const value = files[path]
  assertString(value, `Campaign workspace Markdown file ${path}`)
  return value.replace(/\n$/u, '')
}

export function getCampaignWorkspacePath(campaignId: string): string {
  assertCampaignId(campaignId)
  return `campaigns/${campaignId}`
}

export function mergeCampaignWorkspace(
  current: CampaignWorkspace,
  campaign: Campaign,
): CampaignWorkspace {
  if (current.campaignId !== campaign.id)
    throw new TypeError('Campaign workspace identity cannot change')
  return createCampaignWorkspace(campaign, current.handoffs)
}

export function splitCampaignPublications(publications: Campaign['publications']): {
  controls: CampaignPublicationControl[]
  workspace: CampaignWorkspace['publications']
} {
  return {
    controls: publications.map(({ pack: _pack, ...control }) => control),
    workspace: publications.flatMap(publication => publication.pack
      ? [{ pack: structuredClone(publication.pack), platform: publication.platform }]
      : []),
  }
}
