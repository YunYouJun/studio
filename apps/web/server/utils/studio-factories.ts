import type {
  Campaign,
  CampaignContentSource,
  CampaignCoverReceipt,
  CampaignPublicationWave,
  CampaignSeriesRef,
  ContentSeries,
  PlatformId,
  ProductionTextSource,
  PublicationApproval,
  PublicationFormat,
  PublicationMarkdownSource,
  PublicationPack,
  ReceiptArtifact,
  ReceiptKind,
  ReceiptOutput,
  ReceiptStatus,
  RecordingTakeReceipt,
  StudioProject,
  StudioReceipt,
  VideoProductionEvidence,
  VoiceoverGenerationReceipt,
} from '@yunyoujun/studio-core'
import { createHash, randomUUID } from 'node:crypto'
import { createProjectIdFromUrl, normalizeProjectUrl } from '@yunyoujun/studio-core'

export interface PublicationPackInput {
  artifactRef?: string
  assetIds: string[]
  body: string
  coverProjectRef?: string
  coverText?: string
  ctaText?: string
  ctaUrl?: string
  format?: PublicationFormat
  source?: PublicationMarkdownSource
  summary: string
  tags: string[]
  title: string
}

interface CampaignContentDocumentInput {
  provenance?: ProductionTextSource
  artifactRef?: string
  label: string
  markdown: string
}

interface CampaignVideoPreviewInput {
  production?: VideoProductionEvidence
  artifactRef: string
  aspectRatio: '16:9' | '9:16'
  assetId?: string
  durationMs: number
  id: string
  label: string
  previewUrl?: string
  status: 'draft' | 'preview' | 'ready'
}

interface CampaignVideoVariantInput {
  aspectRatio: '16:9' | '9:16'
  durationTargetMs: number
  id: string
  label: string
  notes: string[]
  platform: PlatformId
  sharedBeatIds: string[]
  sourcePreviewId: string
  strategy: 'reframe'
}

export interface CampaignContentSourceInput {
  brief: CampaignContentDocumentInput
  script: CampaignContentDocumentInput
  storyboard: CampaignContentDocumentInput
  variants: CampaignVideoVariantInput[]
  videoPreviews: CampaignVideoPreviewInput[]
}

interface CampaignInput {
  nextAction: string
  publicationQueue?: CampaignPublicationWave[]
  projectId?: string
  projectUrl: string
  promotionReason?: string
  series?: CampaignSeriesRef
  sourceCampaignId?: string
  summary: string
  targetPlatforms: PlatformId[]
  title: string
}

interface PlanningCampaignInput {
  projectId: string
  projectUrl: string
  promotionReason: string
  series?: CampaignSeriesRef
  sourceCampaignId?: string
  targetDate?: string
  title: string
}

export interface ContentSeriesInput {
  defaultPlatforms: PlatformId[]
  nextAction: string
  status?: ContentSeries['status']
  summary: string
  tagline: string
  title: string
  voiceoverProfile?: ContentSeries['voiceoverProfile']
}

interface ReceiptInputDetails {
  coverGeneration?: CampaignCoverReceipt
  outputs?: ReceiptOutput[]
  projectId?: string
  recordingTake?: RecordingTakeReceipt
  requiresApproval?: boolean
  retryGuidance?: string
  skillId?: string
  status?: ReceiptStatus
  summary: string
  voiceoverGeneration?: VoiceoverGenerationReceipt
}

type ReceiptSubject
  = | { campaignId: string, seriesId?: never }
    | { campaignId?: never, seriesId: string }

type ReceiptInput = ReceiptInputDetails & ReceiptSubject & (
  | {
    artifacts: ReceiptArtifact[]
    invocationId: string
    kind: 'skill_run'
    retryable: boolean
    warnings: string[]
  }
  | {
    artifacts?: ReceiptArtifact[]
    invocationId?: string
    kind: Exclude<ReceiptKind, 'skill_run'>
    retryable?: boolean
    warnings?: string[]
  }
)

function createReadableId(title: string, fallback = 'campaign'): string {
  const prefix = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42)
  return `${prefix || fallback}-${randomUUID().slice(0, 8)}`
}

function hashContent(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

export function createCampaignContentSource(
  input: CampaignContentSourceInput,
  sourceRevision: number,
  now = new Date(),
): CampaignContentSource {
  const createDocument = <Kind extends 'brief' | 'script' | 'storyboard'>(
    kind: Kind,
    document: CampaignContentDocumentInput,
  ) => ({
    ...document,
    contentHash: hashContent({ ...document, kind }),
    kind,
    sourceRevision,
  })
  const brief = createDocument('brief', input.brief)
  const script = createDocument('script', input.script)
  const storyboard = createDocument('storyboard', input.storyboard)
  const videoPreviews = input.videoPreviews.map(preview => ({
    ...preview,
    contentHash: hashContent(preview),
    sourceRevision,
  }))
  const variants = input.variants.map(variant => ({
    ...variant,
    contentHash: hashContent(variant),
    sourceRevision,
  }))

  return {
    brief,
    contentHash: hashContent({
      brief: brief.contentHash,
      script: script.contentHash,
      storyboard: storyboard.contentHash,
      variants: variants.map(variant => variant.contentHash),
      videoPreviews: videoPreviews.map(preview => preview.contentHash),
    }),
    script,
    sourceRevision,
    storyboard,
    updatedAt: now.toISOString(),
    variants,
    videoPreviews,
  }
}

export function createCampaign(
  input: CampaignInput,
  source?: Pick<Campaign, 'assets' | 'content'>,
): Campaign {
  const now = new Date().toISOString()
  return {
    ...input,
    assets: source?.assets.map(asset => ({ ...asset })) ?? [],
    ...(source?.content ? { content: structuredClone(source.content) } : {}),
    createdAt: now,
    id: createReadableId(input.title),
    projectId: input.projectId ?? createProjectIdFromUrl(input.projectUrl),
    promotionReason: input.promotionReason ?? input.summary,
    publications: input.targetPlatforms.map(platform => ({ platform, status: 'planned' })),
    revision: 1,
    stage: 'draft',
    updatedAt: now,
  }
}

export function createPlanningCampaign(input: PlanningCampaignInput): Campaign {
  const now = new Date().toISOString()
  return {
    ...input,
    assets: [],
    createdAt: now,
    id: createReadableId(input.title),
    nextAction: '',
    publications: [],
    revision: 1,
    stage: 'candidate',
    summary: '',
    targetPlatforms: [],
    updatedAt: now,
  }
}

export function createStudioProject(input: { canonicalUrl: string, title: string }): StudioProject {
  const now = new Date().toISOString()
  const canonicalUrl = normalizeProjectUrl(input.canonicalUrl)
  return {
    aliases: [],
    canonicalUrl,
    createdAt: now,
    id: createProjectIdFromUrl(canonicalUrl),
    revision: 1,
    title: input.title,
    updatedAt: now,
  }
}

export function createContentSeries(input: ContentSeriesInput): ContentSeries {
  const now = new Date().toISOString()
  return {
    ...input,
    createdAt: now,
    id: createReadableId(input.title, 'series'),
    revision: 1,
    status: input.status ?? 'active',
    updatedAt: now,
  }
}

export function createStudioReceipt(input: ReceiptInput): StudioReceipt {
  return {
    artifacts: input.artifacts ?? [],
    ...(input.campaignId ? { campaignId: input.campaignId } : { seriesId: input.seriesId }),
    ...(input.coverGeneration ? { coverGeneration: input.coverGeneration } : {}),
    createdAt: new Date().toISOString(),
    id: `receipt-${randomUUID()}`,
    ...(input.invocationId ? { invocationId: input.invocationId } : {}),
    kind: input.kind,
    outputs: input.outputs ?? [],
    ...(input.projectId ? { projectId: input.projectId } : {}),
    ...(input.recordingTake ? { recordingTake: input.recordingTake } : {}),
    requiresApproval: input.requiresApproval ?? false,
    retryable: input.retryable ?? false,
    ...(input.retryGuidance ? { retryGuidance: input.retryGuidance } : {}),
    ...(input.skillId ? { skillId: input.skillId } : {}),
    status: input.status ?? 'succeeded',
    summary: input.summary,
    ...(input.voiceoverGeneration ? { voiceoverGeneration: input.voiceoverGeneration } : {}),
    warnings: input.warnings ?? [],
  }
}

export function createPublicationPack(
  input: PublicationPackInput,
  sourceRevision: number,
  now = new Date(),
): PublicationPack {
  const hashPayload = {
    artifactRef: input.artifactRef ?? null,
    assetIds: input.assetIds,
    body: input.body,
    coverProjectRef: input.coverProjectRef ?? null,
    coverText: input.coverText ?? null,
    ctaText: input.ctaText ?? null,
    ctaUrl: input.ctaUrl ?? null,
    format: input.format ?? null,
    source: input.source ?? null,
    summary: input.summary,
    tags: input.tags,
    title: input.title,
  }

  return {
    ...input,
    contentHash: createHash('sha256').update(JSON.stringify(hashPayload)).digest('hex'),
    preparedAt: now.toISOString(),
    sourceRevision,
  }
}

export function createPublicationApproval(input: {
  approvedBy: string
  assetHashes: Record<string, string>
  campaignRevision: number
  packHash: string
  platform: PlatformId
}, options: { approvalId?: string, now?: Date, ttlMs?: number } = {}): PublicationApproval {
  const now = options.now ?? new Date()
  const ttlMs = options.ttlMs ?? 30 * 60 * 1000

  return {
    approvalId: options.approvalId ?? `approval-${randomUUID()}`,
    assetHashes: input.assetHashes,
    approvedAt: now.toISOString(),
    approvedBy: input.approvedBy,
    campaignRevision: input.campaignRevision,
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
    packHash: input.packHash,
    platform: input.platform,
  }
}
