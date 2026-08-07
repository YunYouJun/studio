import type {
  Campaign,
  CampaignCoverReceipt,
  PlatformId,
  PublicationApproval,
  PublicationFormat,
  PublicationPack,
  ReceiptArtifact,
  ReceiptKind,
  ReceiptOutput,
  ReceiptStatus,
  StudioReceipt,
} from '@yunyoujun/studio-core'
import { createHash, randomUUID } from 'node:crypto'

export interface PublicationPackInput {
  artifactRef?: string
  assetIds: string[]
  body: string
  coverProjectRef?: string
  coverText?: string
  ctaText?: string
  ctaUrl?: string
  format?: PublicationFormat
  summary: string
  tags: string[]
  title: string
}

interface CampaignInput {
  nextAction: string
  projectUrl: string
  summary: string
  targetPlatforms: PlatformId[]
  title: string
}

interface ReceiptInputBase {
  campaignId: string
  coverGeneration?: CampaignCoverReceipt
  outputs?: ReceiptOutput[]
  requiresApproval?: boolean
  retryGuidance?: string
  skillId?: string
  status?: ReceiptStatus
  summary: string
}

type ReceiptInput = ReceiptInputBase & (
  | {
    artifacts: ReceiptArtifact[]
    invocationId: string
    kind: 'skill_run'
    retryable: boolean
    warnings: string[]
  }
  | {
    artifacts?: ReceiptArtifact[]
    invocationId?: never
    kind: Exclude<ReceiptKind, 'skill_run'>
    retryable?: boolean
    warnings?: string[]
  }
)

function createReadableId(title: string): string {
  const prefix = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42)
  return `${prefix || 'campaign'}-${randomUUID().slice(0, 8)}`
}

export function createCampaign(input: CampaignInput): Campaign {
  const now = new Date().toISOString()
  return {
    ...input,
    assets: [],
    createdAt: now,
    id: createReadableId(input.title),
    publications: input.targetPlatforms.map(platform => ({ platform, status: 'planned' })),
    revision: 1,
    stage: 'draft',
    updatedAt: now,
  }
}

export function createStudioReceipt(input: ReceiptInput): StudioReceipt {
  return {
    artifacts: input.artifacts ?? [],
    campaignId: input.campaignId,
    ...(input.coverGeneration ? { coverGeneration: input.coverGeneration } : {}),
    createdAt: new Date().toISOString(),
    id: `receipt-${randomUUID()}`,
    ...(input.invocationId ? { invocationId: input.invocationId } : {}),
    kind: input.kind,
    outputs: input.outputs ?? [],
    requiresApproval: input.requiresApproval ?? false,
    retryable: input.retryable ?? false,
    ...(input.retryGuidance ? { retryGuidance: input.retryGuidance } : {}),
    ...(input.skillId ? { skillId: input.skillId } : {}),
    status: input.status ?? 'succeeded',
    summary: input.summary,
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
