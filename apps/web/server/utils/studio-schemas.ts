import {
  getMissingPublicationPackFields,
  PLATFORM_IDS,
  PUBLICATION_FORMATS,
  RECEIPT_ARTIFACT_KINDS,
  RECEIPT_STATUSES,
} from '@yunyoujun/studio-core'
import { z } from 'zod'

export const platformSchema = z.enum(PLATFORM_IDS)
export const campaignStageSchema = z.enum(['draft', 'prepared', 'recorded', 'published', 'measuring'])
export const publicationStatusSchema = z.enum(['planned', 'ready', 'approved', 'publishing', 'published', 'failed'])
export const publicationFormatSchema = z.enum(PUBLICATION_FORMATS)

export const assetReferenceSchema = z.object({
  assetId: z.string().trim().min(1).max(160),
  kind: z.enum(['cover', 'image', 'video']),
  label: z.string().trim().min(1).max(120),
  provider: z.literal('drive'),
  sha256: z.string().regex(/^[a-f\d]{64}$/i).optional(),
})

export const publicationPackSchema = z.object({
  artifactRef: z.string().trim().min(1).max(2048).optional(),
  assetIds: z.array(z.string().trim().min(1).max(160)).max(20),
  body: z.string().trim().min(1).max(10000),
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  coverProjectRef: z.string().trim().min(1).max(2048).optional(),
  coverText: z.string().trim().min(1).max(160).optional(),
  ctaText: z.string().trim().min(1).max(240).optional(),
  ctaUrl: z.url().max(2048).optional(),
  format: publicationFormatSchema.optional(),
  preparedAt: z.iso.datetime({ offset: true }),
  sourceRevision: z.number().int().positive(),
  summary: z.string().trim().min(1).max(600),
  tags: z.array(z.string().trim().min(1).max(80)).max(20),
  title: z.string().trim().min(1).max(240),
})

export const publicationApprovalSchema = z.object({
  approvalId: z.string().trim().min(1).max(120),
  assetHashes: z.record(z.string().max(160), z.string().regex(/^[a-f\d]{64}$/i)),
  approvedAt: z.iso.datetime({ offset: true }),
  approvedBy: z.string().trim().min(1).max(160),
  campaignRevision: z.number().int().positive(),
  expiresAt: z.iso.datetime({ offset: true }),
  packHash: z.string().regex(/^[a-f\d]{64}$/i),
  platform: platformSchema,
})

export const publicationSchema = z.object({
  approval: publicationApprovalSchema.optional(),
  contentId: z.string().trim().max(160).optional(),
  pack: publicationPackSchema.optional(),
  platform: platformSchema,
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  status: publicationStatusSchema,
  url: z.url().max(2048).optional(),
}).superRefine((value, context) => {
  if (!value.pack)
    return

  for (const field of getMissingPublicationPackFields(value.platform, value.pack)) {
    context.addIssue({
      code: 'custom',
      message: `Xiaohongshu publication pack requires ${field}`,
      path: ['pack', field],
    })
  }
})

export const campaignSchema = z.object({
  assets: z.array(assetReferenceSchema).max(100),
  createdAt: z.iso.datetime({ offset: true }),
  id: z.string().trim().min(1).max(96),
  nextAction: z.string().trim().min(1).max(240),
  projectUrl: z.url().max(2048),
  publications: z.array(publicationSchema).max(10),
  revision: z.number().int().positive(),
  stage: campaignStageSchema,
  summary: z.string().trim().min(1).max(600),
  targetPlatforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
  title: z.string().trim().min(1).max(160),
  updatedAt: z.iso.datetime({ offset: true }),
})

export const createCampaignSchema = z.object({
  nextAction: z.string().trim().min(1).max(240),
  projectUrl: z.url().max(2048),
  summary: z.string().trim().min(1).max(600),
  targetPlatforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
  title: z.string().trim().min(1).max(160),
})

export const updateCampaignSchema = z.object({
  expectedRevision: z.number().int().positive(),
  nextAction: z.string().trim().min(1).max(240).optional(),
  stage: campaignStageSchema.optional(),
}).refine(value => value.nextAction !== undefined || value.stage !== undefined, {
  message: 'At least one campaign field must be updated',
})

export const attachAssetSchema = z.object({
  asset: assetReferenceSchema.required({ sha256: true }),
  expectedRevision: z.number().int().positive(),
})

export const preparePublicationPackSchema = z.object({
  artifactRef: z.string().trim().min(1).max(2048).optional(),
  assetIds: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  body: z.string().trim().min(1).max(10000),
  coverProjectRef: z.string().trim().min(1).max(2048).optional(),
  coverText: z.string().trim().min(1).max(160).optional(),
  ctaText: z.string().trim().min(1).max(240).optional(),
  ctaUrl: z.url().max(2048).optional(),
  expectedRevision: z.number().int().positive(),
  format: publicationFormatSchema.optional(),
  summary: z.string().trim().min(1).max(600),
  tags: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  title: z.string().trim().min(1).max(240),
})

export const approvePublicationsSchema = z.object({
  expectedRevision: z.number().int().positive(),
  platforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
}).refine(value => new Set(value.platforms).size === value.platforms.length, {
  message: 'Publication platforms must be unique',
})

export const publicationReceiptSchema = z.object({
  contentId: z.string().trim().max(160).optional(),
  expectedRevision: z.number().int().positive(),
  publishedAt: z.iso.datetime({ offset: true }),
  url: z.url().max(2048),
})

export const platformFeedbackSchema = z.object({
  summary: z.string().trim().min(3).max(600),
})

export const receiptOutputSchema = z.object({
  label: z.string().trim().min(1).max(80),
  url: z.url().max(2048).optional(),
  value: z.string().trim().min(1).max(600),
})

export const receiptArtifactSchema = z.object({
  kind: z.enum(RECEIPT_ARTIFACT_KINDS),
  platform: platformSchema.optional(),
  ref: z.string().trim().min(1).max(2048),
})

export const skillReceiptSchema = z.object({
  artifacts: z.array(receiptArtifactSchema).max(40),
  campaignId: z.string().trim().min(1).max(96),
  invocationId: z.string().trim().min(1).max(160),
  outputs: z.array(receiptOutputSchema).max(20).default([]),
  requiresApproval: z.boolean().default(true),
  retryable: z.boolean(),
  retryGuidance: z.string().trim().min(1).max(600).optional(),
  skillId: z.string().trim().min(1).max(120),
  status: z.enum(RECEIPT_STATUSES),
  summary: z.string().trim().min(1).max(600),
  warnings: z.array(z.string().trim().min(1).max(600)).max(20),
}).superRefine((value, context) => {
  if (value.retryable && !value.retryGuidance) {
    context.addIssue({
      code: 'custom',
      message: 'Retry guidance is required when retryable is true',
      path: ['retryGuidance'],
    })
  }
})

const campaignCoverOutputSchema = z.object({
  asset: assetReferenceSchema.extend({
    kind: z.literal('cover'),
    sha256: z.string().regex(/^[a-f\d]{64}$/i),
  }),
  auditRef: z.string().trim().min(1).max(2048),
  height: z.number().int().positive().max(10000),
  platform: platformSchema,
  templateId: z.string().trim().min(1).max(120),
  width: z.number().int().positive().max(10000),
})

export const campaignCoverReceiptSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('campaign-cover-generation'),
  campaignId: z.string().trim().min(1).max(96),
  generator: z.object({
    id: z.literal('everything-generator/cover-generator'),
    version: z.string().trim().min(1).max(120),
  }),
  manifestRef: z.string().trim().min(1).max(2048),
  outputs: z.array(campaignCoverOutputSchema).min(1).max(10),
  projectRef: z.string().trim().min(1).max(2048),
  sourceRevision: z.number().int().positive(),
  warnings: z.array(z.object({
    message: z.string().trim().min(1).max(600),
    platform: platformSchema.optional(),
  })).max(20),
})

export const importCampaignCoversSchema = z.object({
  expectedRevision: z.number().int().positive(),
  receipt: campaignCoverReceiptSchema,
})
