import { z } from 'zod'

export const platformSchema = z.enum(['bilibili', 'douyin', 'x'])
export const campaignStageSchema = z.enum(['draft', 'prepared', 'recorded', 'published', 'measuring'])
export const publicationStatusSchema = z.enum(['planned', 'ready', 'published', 'failed'])

export const assetReferenceSchema = z.object({
  assetId: z.string().trim().min(1).max(160),
  kind: z.enum(['cover', 'image', 'video']),
  label: z.string().trim().min(1).max(120),
  provider: z.literal('drive'),
  sha256: z.string().regex(/^[a-f\d]{64}$/i).optional(),
})

export const publicationSchema = z.object({
  contentId: z.string().trim().max(160).optional(),
  platform: platformSchema,
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  status: publicationStatusSchema,
  url: z.url().max(2048).optional(),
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
  targetPlatforms: z.array(platformSchema).min(1).max(3),
  title: z.string().trim().min(1).max(160),
  updatedAt: z.iso.datetime({ offset: true }),
})

export const createCampaignSchema = z.object({
  nextAction: z.string().trim().min(1).max(240),
  projectUrl: z.url().max(2048),
  summary: z.string().trim().min(1).max(600),
  targetPlatforms: z.array(platformSchema).min(1).max(3),
  title: z.string().trim().min(1).max(160),
})

export const updateCampaignSchema = z.object({
  expectedRevision: z.number().int().positive(),
  nextAction: z.string().trim().min(1).max(240).optional(),
  stage: campaignStageSchema.optional(),
}).refine(value => value.nextAction !== undefined || value.stage !== undefined, {
  message: 'At least one campaign field must be updated',
})

export const publicationReceiptSchema = z.object({
  contentId: z.string().trim().max(160).optional(),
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

export const skillReceiptSchema = z.object({
  outputs: z.array(receiptOutputSchema).max(20).default([]),
  requiresApproval: z.boolean().default(true),
  skillId: z.string().trim().min(1).max(120),
  status: z.enum(['failed', 'requires_action', 'succeeded']),
  summary: z.string().trim().min(1).max(600),
})
