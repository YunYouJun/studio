import { PLATFORM_IDS } from '@yunyoujun/studio-core'
import { z } from 'zod'

const hash = z.string().regex(/^[a-f\d]{64}$/i)
const id = z.string().trim().min(1).max(160)
const date = z.iso.datetime({ offset: true })

export const productionTextSourceSchema = z.object({
  adoptedAt: date,
  retrievedAt: date,
  url: z.url().max(2048).refine(value => ['https:', 'http:'].includes(new URL(value).protocol), 'Source must use HTTP(S)'),
  version: z.string().trim().min(1).max(160).optional(),
})

export const videoProductionEvidenceSchema = z.object({
  engine: z.enum(['hyperframes', 'chatcut', 'remotion', 'other']),
  engineVersion: id,
  inputContentHash: hash,
  inputSourceRevision: z.number().int().positive(),
  inputAssets: z.array(z.object({ assetId: id, sha256: hash })).max(100),
  projectRef: z.string().trim().min(1).max(2048),
  subtitleAssetId: id.optional(),
  verification: z.object({
    durationMs: z.number().int().positive().max(14_400_000),
    hasAudio: z.boolean(),
    height: z.number().int().positive().max(16384),
    sha256: hash,
    verifiedAt: date,
    width: z.number().int().positive().max(16384),
  }),
})

export const campaignReviewNoteSchema = z.object({
  assetId: id,
  createdAt: date,
  id,
  previewId: id,
  resolvedAt: date.optional(),
  sha256: hash,
  sourceRevision: z.number().int().positive(),
  text: z.string().trim().min(1).max(2000),
  timeMs: z.number().int().nonnegative().max(14_400_000),
})

const counter = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional()
export const publicationMeasurementSchema = z.object({
  clicks: counter,
  completionRate: z.number().min(0).max(100).optional(),
  favorites: counter,
  observedAt: date,
  platform: z.enum(PLATFORM_IDS),
  productionMinutes: z.number().min(0).max(1_000_000).optional(),
  publicationUrl: z.url().max(2048),
  recordedAt: date,
  window: z.enum(['24h', '7d']),
  views: counter,
})

export const createReviewNoteSchema = campaignReviewNoteSchema
  .omit({ createdAt: true, id: true, resolvedAt: true })
  .extend({ expectedRevision: z.number().int().positive() })

export const resolveReviewNoteSchema = z.object({ expectedRevision: z.number().int().positive(), resolved: z.boolean() })

export const recordMeasurementSchema = publicationMeasurementSchema
  .omit({ recordedAt: true })
  .extend({ expectedRevision: z.number().int().positive() })
  .refine(value => [value.views, value.completionRate, value.favorites, value.clicks, value.productionMinutes].some(item => item !== undefined), 'Record at least one measured value')

const text = z.string().trim().min(1).max(100000)
export const productionAdoptionSchema = z.object({
  brief: text,
  expectedRevision: z.number().int().positive(),
  expectedSourceRevision: z.number().int().nonnegative(),
  mode: z.enum(['preview', 'apply']),
  proposalHash: z.string().regex(/^[a-f\d]{64}$/i).optional(),
  script: text,
  source: productionTextSourceSchema.omit({ adoptedAt: true }),
  storyboard: text,
})
