import type {
  Campaign,
  PlatformId,
  ReceiptKind,
  ReceiptOutput,
  ReceiptStatus,
  StudioReceipt,
} from '@yunyoujun/studio-core'
import { randomUUID } from 'node:crypto'

interface CampaignInput {
  nextAction: string
  projectUrl: string
  summary: string
  targetPlatforms: PlatformId[]
  title: string
}

interface ReceiptInput {
  campaignId: string
  kind: ReceiptKind
  outputs?: ReceiptOutput[]
  requiresApproval?: boolean
  skillId?: string
  status?: ReceiptStatus
  summary: string
}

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
    campaignId: input.campaignId,
    createdAt: new Date().toISOString(),
    id: `receipt-${randomUUID()}`,
    kind: input.kind,
    outputs: input.outputs ?? [],
    requiresApproval: input.requiresApproval ?? false,
    ...(input.skillId ? { skillId: input.skillId } : {}),
    status: input.status ?? 'succeeded',
    summary: input.summary,
  }
}
