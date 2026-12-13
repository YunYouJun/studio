import {
  getMissingPublicationPackFields,
  PLATFORM_IDS,
  PLATFORM_LABELS,
  PUBLICATION_FORMATS,
  RECEIPT_ARTIFACT_KINDS,
  RECEIPT_STATUSES,
} from '@yunyoujun/studio-core'
import { z } from 'zod'
import { STUDIO_DRIVE_MAX_UPLOAD_BYTES } from '../../shared/drive-upload'
import { campaignReviewNoteSchema, productionTextSourceSchema, publicationMeasurementSchema, videoProductionEvidenceSchema } from './production-schemas'

export const platformSchema = z.enum(PLATFORM_IDS)
export const campaignStageSchema = z.enum(['candidate', 'queued', 'draft', 'prepared', 'recorded', 'published', 'measuring', 'archived'])
const campaignActiveStageSchema = z.enum(['draft', 'prepared', 'recorded', 'published', 'measuring'])
const campaignArchivableStageSchema = z.enum(['candidate', 'queued', 'draft', 'prepared', 'recorded', 'published', 'measuring'])
export const contentSeriesStatusSchema = z.enum(['active', 'paused', 'archived'])
export const publicationStatusSchema = z.enum(['planned', 'ready', 'approved', 'publishing', 'published', 'failed'])
export const publicationFormatSchema = z.enum(PUBLICATION_FORMATS)
export const recordingOperationSchema = z.enum(['compose', 'denoise', 'normalize', 'proxy', 'transcribe', 'trim'])
export const recordingRoleSchema = z.enum(['camera', 'narration', 'screen'])
export const recordingTakeStatusSchema = z.enum(['captured', 'processed', 'ready'])

export const studioDriveUploadRequestSchema = z.object({
  bytes: z.number().int().positive().max(STUDIO_DRIVE_MAX_UPLOAD_BYTES),
  contentType: z.string().trim().min(1).max(255).refine(value => (
    /^(?:audio|image|video)\/[\w!#$&^.+-]+$/iu.test(value)
    || ['application/json', 'application/x-subrip', 'text/plain', 'text/vtt'].includes(value)
  ), 'Unsupported Studio upload content type'),
  name: z.string().trim().min(1).max(255).refine(value => !/[\p{Cc}/\\]/u.test(value), 'Upload filename is invalid'),
  parentId: z.string().trim().min(1).max(160).nullable().default(null),
})

export const assetReferenceSchema = z.object({
  assetId: z.string().trim().min(1).max(160),
  kind: z.enum(['audio', 'cover', 'image', 'subtitle', 'video']),
  label: z.string().trim().min(1).max(120),
  provider: z.literal('drive'),
  sha256: z.string().regex(/^[a-f\d]{64}$/i).optional(),
})

const campaignSourceRevisionSchema = z.number().int().positive()

const campaignContentDocumentInputSchema = z.object({
  provenance: productionTextSourceSchema.optional(),
  artifactRef: z.string().trim().min(1).max(2048).optional(),
  label: z.string().trim().min(1).max(120),
  markdown: z.string().trim().min(1).max(100000),
})

const campaignContentDocumentSchema = campaignContentDocumentInputSchema.extend({
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  kind: z.enum(['brief', 'script', 'storyboard']),
  sourceRevision: campaignSourceRevisionSchema,
})

const campaignVideoPreviewInputSchema = z.object({
  production: videoProductionEvidenceSchema.optional(),
  artifactRef: z.string().trim().min(1).max(2048),
  aspectRatio: z.enum(['16:9', '9:16']),
  assetId: z.string().trim().min(1).max(160).optional(),
  durationMs: z.number().int().positive().max(4 * 60 * 60 * 1000),
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(120),
  previewUrl: z.url().max(2048).optional(),
  status: z.enum(['draft', 'preview', 'ready']),
})

const campaignVideoPreviewSchema = campaignVideoPreviewInputSchema.extend({
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  sourceRevision: campaignSourceRevisionSchema,
})

const campaignVideoVariantInputSchema = z.object({
  aspectRatio: z.enum(['16:9', '9:16']),
  durationTargetMs: z.number().int().positive().max(4 * 60 * 60 * 1000),
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(120),
  notes: z.array(z.string().trim().min(1).max(600)).max(20),
  platform: platformSchema,
  sharedBeatIds: z.array(z.string().trim().min(1).max(120)).min(1).max(40),
  sourcePreviewId: z.string().trim().min(1).max(120),
  strategy: z.literal('reframe'),
})

const campaignVideoVariantSchema = campaignVideoVariantInputSchema.extend({
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  sourceRevision: campaignSourceRevisionSchema,
})

export const campaignContentSourceSchema = z.object({
  brief: campaignContentDocumentSchema.extend({ kind: z.literal('brief') }),
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  script: campaignContentDocumentSchema.extend({ kind: z.literal('script') }),
  sourceRevision: campaignSourceRevisionSchema,
  storyboard: campaignContentDocumentSchema.extend({ kind: z.literal('storyboard') }),
  updatedAt: z.iso.datetime({ offset: true }),
  variants: z.array(campaignVideoVariantSchema).max(20),
  videoPreviews: z.array(campaignVideoPreviewSchema).max(20),
}).superRefine((value, context) => {
  const artifacts = [value.brief, value.script, value.storyboard, ...value.videoPreviews, ...value.variants]
  artifacts.forEach((artifact, index) => {
    if (artifact.sourceRevision !== value.sourceRevision) {
      context.addIssue({
        code: 'custom',
        message: 'Every content artifact must bind the same source revision',
        path: ['sourceRevision', index],
      })
    }
  })

  const previewIds = new Set(value.videoPreviews.map(preview => preview.id))
  if (previewIds.size !== value.videoPreviews.length)
    context.addIssue({ code: 'custom', message: 'Video preview IDs must be unique', path: ['videoPreviews'] })
  if (new Set(value.variants.map(variant => variant.id)).size !== value.variants.length)
    context.addIssue({ code: 'custom', message: 'Video variant IDs must be unique', path: ['variants'] })
  value.variants.forEach((variant, index) => {
    if (!previewIds.has(variant.sourcePreviewId)) {
      context.addIssue({
        code: 'custom',
        message: 'Video variant must reuse an existing source preview',
        path: ['variants', index, 'sourcePreviewId'],
      })
    }
  })
})

export const publicationMarkdownSourceSchema = z.object({
  branch: z.string().trim().min(1).max(160),
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  path: z.string().trim().min(1).max(1024),
  provider: z.literal('github'),
  repository: z.string().trim().min(3).max(240),
  revision: z.string().regex(/^[a-f\d]{40}$/i),
})

export const publicationPackSchema = z.object({
  artifactRef: z.string().trim().min(1).max(2048).optional(),
  assetIds: z.array(z.string().trim().min(1).max(160)).max(20),
  body: z.string().trim().min(1).max(120000),
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  coverProjectRef: z.string().trim().min(1).max(2048).optional(),
  coverText: z.string().trim().min(1).max(160).optional(),
  ctaText: z.string().trim().min(1).max(240).optional(),
  ctaUrl: z.url().max(2048).optional(),
  format: publicationFormatSchema.optional(),
  preparedAt: z.iso.datetime({ offset: true }),
  source: publicationMarkdownSourceSchema.optional(),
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

export const publicationDispatchSchema = z.object({
  archiveId: z.string().max(160).optional(),
  adapter: z.enum(['x', 'bilibili-browser', 'douyin-browser', 'xiaohongshu-browser']),
  assetHashes: z.record(z.string().max(160), z.string().regex(/^[a-f\d]{64}$/i)),
  attemptId: z.string().trim().min(1).max(120),
  completedAt: z.iso.datetime({ offset: true }).optional(),
  errorCode: z.string().trim().min(1).max(120).optional(),
  errorMessage: z.string().trim().min(1).max(600).optional(),
  packHash: z.string().regex(/^[a-f\d]{64}$/i),
  sourceRevision: z.number().int().positive(),
  startedAt: z.iso.datetime({ offset: true }),
  startedBy: z.string().trim().min(1).max(160),
  state: z.enum(['failed', 'in_progress', 'succeeded', 'unknown']),
})

export const campaignArchiveAssetDescriptorSchema = z.object({
  assetId: z.string().trim().min(1).max(160),
  kind: z.enum(['audio', 'cover', 'image', 'subtitle', 'video']),
  label: z.string().trim().min(1).max(120),
  sha256: z.string().regex(/^[a-f\d]{64}$/i),
})

export const campaignArchiveDeliverableRecordSchema = z.object({
  assetHashes: z.record(z.string().trim().min(1).max(160), z.string().regex(/^[a-f\d]{64}$/i)),
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  id: z.string().trim().min(1).max(160),
  kind: z.enum(['handoff', 'platform']),
  platform: platformSchema.optional(),
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  skipReason: z.string().trim().min(1).max(600).optional(),
  status: z.enum(['approved', 'pending_approval', 'published', 'rejected', 'skipped', 'superseded']),
  url: z.url().max(2048).optional(),
}).superRefine((value, context) => {
  if (value.kind === 'platform' && !value.platform)
    context.addIssue({ code: 'custom', message: 'A platform deliverable requires a platform', path: ['platform'] })
  if (value.kind === 'handoff' && value.platform)
    context.addIssue({ code: 'custom', message: 'A handoff deliverable cannot include a platform', path: ['platform'] })
  if (value.status === 'skipped' && !value.skipReason)
    context.addIssue({ code: 'custom', message: 'A skipped deliverable requires a reason', path: ['skipReason'] })
})

export const campaignArchiveRecordSchema = z.object({
  approval: z.object({
    approvedAt: z.iso.datetime({ offset: true }),
    approvedBy: z.string().trim().min(1).max(160),
  }).optional(),
  archiveId: z.string().trim().regex(/^\w[\w.-]{0,159}$/u),
  archiveVersion: z.string().regex(/^\d{4}\.\d{2}\.\d{2}\.[1-9]\d*$/u),
  bundleAssetId: z.string().trim().min(1).max(160),
  bundleSha256: z.string().regex(/^[a-f\d]{64}$/i),
  campaignId: z.string().trim().min(1).max(96),
  contentRef: z.object({
    branch: z.string().trim().min(1).max(160),
    commitSha: z.string().regex(/^[a-f\d]{40}$/i),
    path: z.string().regex(/^campaigns\/[a-z\d][a-z\d._-]{0,95}$/u),
    provider: z.enum(['git', 'local', 'memory']),
    repository: z.string().trim().min(1).max(240),
    treeSha: z.string().regex(/^[a-f\d]{40}$/i),
  }),
  createdAt: z.iso.datetime({ offset: true }),
  deliverables: z.array(campaignArchiveDeliverableRecordSchema).min(1).max(32),
  inputHash: z.string().regex(/^[a-f\d]{64}$/i),
  manifestHash: z.string().regex(/^[a-f\d]{64}$/i),
  provider: z.literal('drive'),
  rejection: z.object({
    reason: z.string().trim().min(1).max(600),
    rejectedAt: z.iso.datetime({ offset: true }),
    rejectedBy: z.string().trim().min(1).max(160),
  }).optional(),
  schemaVersion: z.literal(1),
  sourceRevision: z.number().int().positive().optional(),
  status: z.enum(['approved', 'partially_published', 'pending_approval', 'published', 'rejected', 'superseded']),
  supersedesArchiveId: z.string().trim().min(1).max(160).optional(),
  supersededAt: z.iso.datetime({ offset: true }).optional(),
}).superRefine((value, context) => {
  const deliverableIds = value.deliverables.map(deliverable => deliverable.id)
  if (new Set(deliverableIds).size !== deliverableIds.length)
    context.addIssue({ code: 'custom', message: 'Archive deliverable IDs must be unique', path: ['deliverables'] })
  if (value.status === 'approved' && !value.approval)
    context.addIssue({ code: 'custom', message: 'An approved archive requires approval metadata', path: ['approval'] })
  if (value.status === 'rejected' && !value.rejection)
    context.addIssue({ code: 'custom', message: 'A rejected archive requires rejection metadata', path: ['rejection'] })
})

export const campaignArchiveTombstoneSchema = z.object({
  archiveId: z.string().trim().regex(/^\w[\w.-]{0,159}$/u),
  archiveVersion: z.string().regex(/^\d{4}\.\d{2}\.\d{2}\.[1-9]\d*$/u),
  campaignId: z.string().trim().min(1).max(96),
  deletedAt: z.iso.datetime({ offset: true }),
  manifestHash: z.string().regex(/^[a-f\d]{64}$/i),
  terminalStatus: z.enum(['rejected', 'superseded']),
})

export const archiveExecutionLeaseSchema = z.object({
  archiveId: z.string().trim().min(1).max(160),
  campaignId: z.string().trim().min(1).max(96),
  consumedAt: z.iso.datetime({ offset: true }).optional(),
  createdAt: z.iso.datetime({ offset: true }),
  createdBy: z.string().trim().min(1).max(160),
  deliverableId: z.string().trim().min(1).max(160),
  expiresAt: z.iso.datetime({ offset: true }),
  leaseId: z.string().uuid(),
  status: z.enum(['active', 'consumed', 'expired', 'revoked']),
})

export const publicationReconciliationSchema = z.object({
  archiveId: z.string().min(1).max(160).optional(),
  assetHashes: z.record(z.string().min(1).max(160), z.string().regex(/^[a-f\d]{64}$/iu)),
  packHash: z.string().regex(/^[a-f\d]{64}$/iu),
  recordedAt: z.iso.datetime({ offset: true }),
  recordedBy: z.string().min(1).max(160),
  sourceRevision: z.number().int().positive(),
})

export const publicationSchema = z.object({
  approval: publicationApprovalSchema.optional(),
  contentId: z.string().trim().max(160).optional(),
  dispatch: publicationDispatchSchema.optional(),
  pack: publicationPackSchema.optional(),
  platform: platformSchema,
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  reconciliation: publicationReconciliationSchema.optional(),
  status: publicationStatusSchema,
  url: z.url().max(2048).optional(),
}).superRefine((value, context) => {
  if (!value.pack || value.status === 'planned')
    return

  for (const field of getMissingPublicationPackFields(value.platform, value.pack)) {
    context.addIssue({
      code: 'custom',
      message: `${PLATFORM_LABELS[value.platform]} publication pack requires a valid ${field}`,
      path: ['pack', field],
    })
  }
})

export const campaignShareHandoffDraftSchema = z.object({
  assetIds: z.array(z.string().trim().min(1).max(160)).max(20),
  body: z.string().trim().min(1).max(120000),
  destinationUrl: z.url().max(2048),
  extra: z.record(z.string().max(120), z.unknown()).optional(),
  id: z.string().regex(/^[a-z\d][a-z\d-]{0,63}$/u),
  title: z.string().trim().min(1).max(240),
})

export const campaignWorkspaceSchema = z.object({
  assets: z.array(assetReferenceSchema).max(100),
  campaignId: z.string().trim().regex(/^[a-z\d][a-z\d._-]{0,95}$/u),
  handoffs: z.array(campaignShareHandoffDraftSchema).max(20),
  publications: z.array(z.object({
    pack: publicationPackSchema,
    platform: platformSchema,
  })).max(PLATFORM_IDS.length),
  schemaVersion: z.literal(1),
  source: campaignContentSourceSchema.optional(),
  updatedAt: z.iso.datetime({ offset: true }),
})

export const campaignPublicationWaveSchema = z.object({
  id: z.string().trim().min(1).max(96),
  label: z.string().trim().min(1).max(120),
  platforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
})

export const campaignSeriesRefSchema = z.object({
  episodeNumber: z.number().int().positive().optional(),
  seriesId: z.string().trim().min(1).max(96),
})

export const recordingQualitySchema = z.object({
  channels: z.number().int().positive().max(32).optional(),
  frameRate: z.number().positive().max(1000).optional(),
  height: z.number().int().positive().max(16384).optional(),
  integratedLufs: z.number().min(-100).max(10).optional(),
  sampleRateHz: z.number().int().positive().max(768000).optional(),
  truePeakDbtp: z.number().min(-100).max(10).optional(),
  width: z.number().int().positive().max(16384).optional(),
})

export const recordingTakeSourceSnapshotSchema = z.object({
  artifactRef: z.string().trim().min(1).max(2048),
  contentHash: z.string().regex(/^[a-f\d]{64}$/i),
  recordedAt: z.iso.datetime({ offset: true }),
  recovered: z.boolean().optional(),
  segmentId: z.string().trim().min(1).max(160),
  segmentTitle: z.string().trim().min(1).max(240),
  takeNumber: z.number().int().positive().max(10000),
})

export const recordingTakeSchema = z.object({
  captureSource: recordingTakeSourceSnapshotSchema.optional(),
  durationMs: z.number().int().positive().max(24 * 60 * 60 * 1000),
  id: z.string().trim().min(1).max(160),
  importedAt: z.iso.datetime({ offset: true }),
  operations: z.array(recordingOperationSchema).max(12),
  originalAssetId: z.string().trim().min(1).max(160),
  processedAssetId: z.string().trim().min(1).max(160).optional(),
  processorReceipt: z.string().trim().min(1).max(600).optional(),
  quality: recordingQualitySchema,
  role: recordingRoleSchema,
  sourceRevision: z.number().int().positive().optional(),
  status: recordingTakeStatusSchema,
  transcriptRef: z.string().trim().min(1).max(2048).optional(),
  warnings: z.array(z.string().trim().min(1).max(600)).max(20),
})

export const campaignRecordingWorkflowSchema = z.object({
  selectedByRole: z.object({
    camera: z.string().trim().min(1).max(160).optional(),
    narration: z.string().trim().min(1).max(160).optional(),
    screen: z.string().trim().min(1).max(160).optional(),
  }),
  takes: z.array(recordingTakeSchema).max(100),
}).superRefine((value, context) => {
  const takeIds = new Set<string>()
  value.takes.forEach((take, index) => {
    if (takeIds.has(take.id)) {
      context.addIssue({
        code: 'custom',
        message: 'Recording take IDs must be unique',
        path: ['takes', index, 'id'],
      })
    }
    takeIds.add(take.id)
  })

  for (const [role, takeId] of Object.entries(value.selectedByRole)) {
    if (!takeId)
      continue
    const take = value.takes.find(candidate => candidate.id === takeId)
    if (!take || take.role !== role || take.status !== 'ready') {
      context.addIssue({
        code: 'custom',
        message: 'Selected recording take must exist, match its role and be ready',
        path: ['selectedByRole', role],
      })
    }
  }
})

const seriesVoiceoverVoiceSchema = z.object({
  label: z.string().trim().min(1).max(80),
  speed: z.number().min(0.5).max(2),
  voiceId: z.string().trim().min(1).max(160),
  voiceKind: z.enum(['cloned', 'preset']),
})

const seriesVoiceoverProfileSchema = z.object({
  defaultVoice: seriesVoiceoverVoiceSchema,
  longFormVoice: seriesVoiceoverVoiceSchema.optional(),
  model: z.string().trim().min(1).max(120),
  provider: z.enum(['elevenlabs', 'minimax']),
})

export const contentSeriesSchema = z.object({
  createdAt: z.iso.datetime({ offset: true }),
  defaultPlatforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
  id: z.string().trim().min(1).max(96),
  nextAction: z.string().trim().min(1).max(240),
  revision: z.number().int().positive(),
  status: contentSeriesStatusSchema,
  summary: z.string().trim().min(1).max(600),
  tagline: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(160),
  updatedAt: z.iso.datetime({ offset: true }),
  voiceoverProfile: seriesVoiceoverProfileSchema.optional(),
})

export const studioProjectSchema = z.object({
  aliases: z.array(z.url().max(2048)).max(20),
  canonicalUrl: z.url().max(2048),
  createdAt: z.iso.datetime({ offset: true }),
  id: z.string().trim().min(1).max(96),
  revision: z.number().int().positive(),
  title: z.string().trim().min(1).max(160),
  updatedAt: z.iso.datetime({ offset: true }),
})

const campaignBaseSchema = z.object({
  measurements: z.array(publicationMeasurementSchema).max(100).optional(),
  reviewNotes: z.array(campaignReviewNoteSchema).max(300).optional(),
  archivedFrom: campaignArchivableStageSchema.optional(),
  assets: z.array(assetReferenceSchema).max(100),
  content: campaignContentSourceSchema.optional(),
  createdAt: z.iso.datetime({ offset: true }),
  id: z.string().trim().min(1).max(96),
  nextAction: z.string().trim().max(240),
  publicationQueue: z.array(campaignPublicationWaveSchema).min(1).max(PLATFORM_IDS.length).optional(),
  projectId: z.string().trim().min(1).max(96).optional(),
  projectUrl: z.url().max(2048),
  promotionReason: z.string().trim().min(1).max(600).optional(),
  publications: z.array(publicationSchema).max(PLATFORM_IDS.length),
  queueRank: z.number().finite().nullable().optional(),
  recording: campaignRecordingWorkflowSchema.optional(),
  revision: z.number().int().positive(),
  series: campaignSeriesRefSchema.optional(),
  sourceCampaignId: z.string().trim().min(1).max(96).optional(),
  stage: campaignStageSchema,
  summary: z.string().trim().max(600),
  targetDate: z.iso.date().nullable().optional(),
  targetPlatforms: z.array(platformSchema).max(PLATFORM_IDS.length),
  title: z.string().trim().min(1).max(160),
  updatedAt: z.iso.datetime({ offset: true }),
})

type CampaignChecks = Omit<z.infer<typeof campaignBaseSchema>, 'publications'> & { publications: { platform: string }[] }
function checkCampaign(value: CampaignChecks, context: z.RefinementCtx) {
  const activeResult = campaignActiveStageSchema.safeParse(value.stage)
  if (activeResult.success) {
    if (!value.nextAction) {
      context.addIssue({ code: 'custom', message: 'An active campaign requires one next action', path: ['nextAction'] })
    }
    if (!value.summary) {
      context.addIssue({ code: 'custom', message: 'An active campaign requires a verified summary', path: ['summary'] })
    }
    if (!value.targetPlatforms.length) {
      context.addIssue({ code: 'custom', message: 'An active campaign requires at least one target platform', path: ['targetPlatforms'] })
    }
  }

  if (value.stage === 'candidate' || value.stage === 'queued') {
    if (!value.projectId) {
      context.addIssue({ code: 'custom', message: 'A planning campaign must belong to a project', path: ['projectId'] })
    }
    if (!value.promotionReason) {
      context.addIssue({ code: 'custom', message: 'A planning campaign requires a promotion reason', path: ['promotionReason'] })
    }
    if (value.publications.length || value.targetPlatforms.length) {
      context.addIssue({ code: 'custom', message: 'Planning campaigns cannot contain publication work', path: ['publications'] })
    }
  }

  if (value.stage === 'queued' && value.queueRank == null) {
    context.addIssue({ code: 'custom', message: 'A queued campaign requires an explicit queue rank', path: ['queueRank'] })
  }
  if (value.stage !== 'queued' && value.queueRank != null) {
    context.addIssue({ code: 'custom', message: 'Only queued campaigns can keep a queue rank', path: ['queueRank'] })
  }

  if (value.publicationQueue) {
    const waveIds = new Set<string>()
    const queuePlatforms: string[] = []
    value.publicationQueue.forEach((wave, waveIndex) => {
      if (waveIds.has(wave.id)) {
        context.addIssue({
          code: 'custom',
          message: 'Publication queue wave IDs must be unique',
          path: ['publicationQueue', waveIndex, 'id'],
        })
      }
      waveIds.add(wave.id)

      wave.platforms.forEach((platform, platformIndex) => {
        if (queuePlatforms.includes(platform)) {
          context.addIssue({
            code: 'custom',
            message: 'A platform can appear in only one publication queue wave',
            path: ['publicationQueue', waveIndex, 'platforms', platformIndex],
          })
        }
        queuePlatforms.push(platform)
      })
    })

    const publicationPlatforms = value.publications.map(publication => publication.platform)
    publicationPlatforms.forEach((platform, index) => {
      if (publicationPlatforms.indexOf(platform) !== index) {
        context.addIssue({
          code: 'custom',
          message: 'A campaign can contain only one publication per platform',
          path: ['publications', index, 'platform'],
        })
      }
    })
    if (queuePlatforms.length !== value.targetPlatforms.length
      || queuePlatforms.some((platform, index) => value.targetPlatforms[index] !== platform)) {
      context.addIssue({
        code: 'custom',
        message: 'Publication queue must cover target platforms in release order',
        path: ['publicationQueue'],
      })
    }
    if (queuePlatforms.some((platform, index) => publicationPlatforms[index] !== platform)) {
      context.addIssue({
        code: 'custom',
        message: 'Queued campaign publications must follow the publication queue order before optional drafts',
        path: ['publications'],
      })
    }
  }

  if (value.recording) {
    const assetIds = new Set(value.assets.map(asset => asset.assetId))
    value.recording.takes.forEach((take, index) => {
      if (!assetIds.has(take.originalAssetId)) {
        context.addIssue({
          code: 'custom',
          message: 'Recording original asset must be attached to the campaign',
          path: ['recording', 'takes', index, 'originalAssetId'],
        })
      }
      if (take.processedAssetId && !assetIds.has(take.processedAssetId)) {
        context.addIssue({
          code: 'custom',
          message: 'Recording processed asset must be attached to the campaign',
          path: ['recording', 'takes', index, 'processedAssetId'],
        })
      }
    })
  }
}

export const campaignSchema = campaignBaseSchema.superRefine(checkCampaign)

// Read historical schedules separately from write/approval schemas. A schedule
// is neither a dispatch authorization nor proof of publication.
const schedule = z.object({
  status: z.literal('scheduled'),
  scheduledAt: z.iso.datetime({ offset: true }),
})
const channelSchedule = schedule.extend({ platform: z.literal('wechat-channels') })
const campaignView = campaignBaseSchema.extend({
  channelSchedule: channelSchedule.optional(),
  publications: z.array(z.union([
    publicationSchema,
    schedule.extend({ platform: platformSchema, pack: publicationPackSchema.optional() }),
  ])).max(PLATFORM_IDS.length),
}).superRefine(checkCampaign)

export function parseCampaignView(value: { publications: unknown[] }) {
  const channels = value.publications.filter(p => channelSchedule.safeParse(p).success)
  if (channels.length > 1)
    throw new Error('Duplicate Video Channels schedules')
  return campaignView.parse({
    ...value,
    channelSchedule: channels[0],
    publications: value.publications.filter(p => !channels.includes(p)),
  })
}

export const campaignContentRefSchema = z.object({
  branch: z.string().trim().min(1).max(160),
  commitSha: z.string().regex(/^[a-f\d]{40}$/i),
  path: z.string().regex(/^campaigns\/[a-z\d][a-z\d._-]{0,95}$/u),
  provider: z.enum(['git', 'local', 'memory']),
  repository: z.string().trim().min(1).max(240),
  treeSha: z.string().regex(/^[a-f\d]{40}$/i),
})

export const campaignPublicationControlSchema = z.object({
  approval: publicationApprovalSchema.optional(),
  contentId: z.string().trim().max(160).optional(),
  dispatch: publicationDispatchSchema.optional(),
  platform: platformSchema,
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  reconciliation: publicationReconciliationSchema.optional(),
  status: publicationStatusSchema,
  url: z.url().max(2048).optional(),
})

export const campaignControlRecordSchema = campaignBaseSchema
  .omit({ assets: true, content: true, publications: true })
  .extend({
    contentRef: campaignContentRefSchema,
    publications: z.array(campaignPublicationControlSchema).max(PLATFORM_IDS.length),
  })

const createActiveCampaignSchema = z.object({
  kind: z.literal('active').optional(),
  nextAction: z.string().trim().min(1).max(240),
  projectUrl: z.url().max(2048),
  publishSequentially: z.boolean().optional(),
  seriesId: z.string().trim().min(1).max(96).optional(),
  sourceCampaignId: z.string().trim().min(1).max(96).optional(),
  summary: z.string().trim().min(1).max(600),
  targetPlatforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
  title: z.string().trim().min(1).max(160),
})

const projectSelectionSchema = z.union([
  z.object({ projectId: z.string().trim().min(1).max(96) }),
  z.object({ canonicalUrl: z.url().max(2048), title: z.string().trim().min(1).max(160) }),
])

export const createPlanningCampaignSchema = z.object({
  invocationId: z.string().trim().min(1).max(160).optional(),
  kind: z.literal('candidate'),
  project: projectSelectionSchema,
  promotionReason: z.string().trim().min(1).max(600),
  seriesId: z.string().trim().min(1).max(96).optional(),
  sourceCampaignId: z.string().trim().min(1).max(96).optional(),
  targetDate: z.iso.date().optional(),
  title: z.string().trim().min(1).max(160),
})

export const createCampaignSchema = z.union([createPlanningCampaignSchema, createActiveCampaignSchema])

const planningMutationBaseSchema = z.object({
  expectedRevision: z.number().int().positive(),
  invocationId: z.string().trim().min(1).max(160).optional(),
})

export const mutateCampaignPlanningSchema = z.discriminatedUnion('action', [
  planningMutationBaseSchema.extend({
    action: z.literal('enqueue'),
    beforeCampaignId: z.string().trim().min(1).max(96).optional(),
  }),
  planningMutationBaseSchema.extend({
    action: z.literal('move'),
    beforeCampaignId: z.string().trim().min(1).max(96).optional(),
  }),
  planningMutationBaseSchema.extend({ action: z.literal('withdraw') }),
  planningMutationBaseSchema.extend({
    action: z.literal('update'),
    promotionReason: z.string().trim().min(1).max(600).optional(),
    targetDate: z.iso.date().nullable().optional(),
    title: z.string().trim().min(1).max(160).optional(),
  }).refine(value => value.promotionReason !== undefined || value.targetDate !== undefined || value.title !== undefined, {
    message: 'At least one planning field must be updated',
  }),
  planningMutationBaseSchema.extend({
    action: z.literal('start'),
    nextAction: z.string().trim().min(1).max(240),
    summary: z.string().trim().min(1).max(600),
    targetPlatforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
  }),
  planningMutationBaseSchema.extend({ action: z.literal('archive') }),
])

export const createContentSeriesSchema = z.object({
  defaultPlatforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
  nextAction: z.string().trim().min(1).max(240),
  status: contentSeriesStatusSchema.optional(),
  summary: z.string().trim().min(1).max(600),
  tagline: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(160),
  voiceoverProfile: seriesVoiceoverProfileSchema.optional(),
})

export const updateCampaignSchema = z.object({
  expectedRevision: z.number().int().positive(),
  nextAction: z.string().trim().min(1).max(240).optional(),
  stage: campaignActiveStageSchema.optional(),
}).refine(value => value.nextAction !== undefined || value.stage !== undefined, {
  message: 'At least one campaign field must be updated',
})

export const updateCampaignDistributionSchema = z.object({
  expectedRevision: z.number().int().positive(),
  publicationQueue: z.array(campaignPublicationWaveSchema).min(1).max(PLATFORM_IDS.length),
}).superRefine((value, context) => {
  const waveIds = new Set<string>()
  const platforms = new Set<string>()
  value.publicationQueue.forEach((wave, waveIndex) => {
    if (waveIds.has(wave.id)) {
      context.addIssue({
        code: 'custom',
        message: 'Publication queue wave IDs must be unique',
        path: ['publicationQueue', waveIndex, 'id'],
      })
    }
    waveIds.add(wave.id)

    wave.platforms.forEach((platform, platformIndex) => {
      if (platforms.has(platform)) {
        context.addIssue({
          code: 'custom',
          message: 'A platform can appear in only one publication queue wave',
          path: ['publicationQueue', waveIndex, 'platforms', platformIndex],
        })
      }
      platforms.add(platform)
    })
  })
})

export const updateCampaignContentSchema = z.object({
  brief: campaignContentDocumentInputSchema,
  expectedRevision: z.number().int().positive(),
  expectedSourceRevision: z.number().int().nonnegative(),
  script: campaignContentDocumentInputSchema,
  storyboard: campaignContentDocumentInputSchema,
  variants: z.array(campaignVideoVariantInputSchema).max(20),
  videoPreviews: z.array(campaignVideoPreviewInputSchema).max(20),
}).superRefine((value, context) => {
  const previewIds = new Set(value.videoPreviews.map(preview => preview.id))
  if (previewIds.size !== value.videoPreviews.length)
    context.addIssue({ code: 'custom', message: 'Video preview IDs must be unique', path: ['videoPreviews'] })
  if (new Set(value.variants.map(variant => variant.id)).size !== value.variants.length)
    context.addIssue({ code: 'custom', message: 'Video variant IDs must be unique', path: ['variants'] })
  value.variants.forEach((variant, index) => {
    if (!previewIds.has(variant.sourcePreviewId)) {
      context.addIssue({
        code: 'custom',
        message: 'Video variant must reuse an existing source preview',
        path: ['variants', index, 'sourcePreviewId'],
      })
    }
  })
})

export const attachAssetSchema = z.object({
  asset: assetReferenceSchema.required({ sha256: true }),
  expectedRevision: z.number().int().positive(),
})

function isAllowedUrlScheme(value: string, protocols: readonly string[]): boolean {
  try {
    return protocols.includes(new URL(value).protocol)
  }
  catch {
    return false
  }
}

export const preparePublicationPackSchema = z.object({
  artifactRef: z.string().trim().min(1).max(2048).optional(),
  assetIds: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  body: z.string().trim().min(1).max(120000),
  coverProjectRef: z.string().trim().min(1).max(2048).refine(value => isAllowedUrlScheme(value, ['http:', 'https:', 'drive:']), 'Cover project reference must use http, https, or drive URL').optional(),
  coverText: z.string().trim().min(1).max(160).optional(),
  ctaText: z.string().trim().min(1).max(240).optional(),
  ctaUrl: z.url().max(2048).refine(value => isAllowedUrlScheme(value, ['http:', 'https:']), 'CTA URL must use http or https').optional(),
  expectedRevision: z.number().int().positive(),
  format: publicationFormatSchema.optional(),
  source: publicationMarkdownSourceSchema.optional(),
  summary: z.string().trim().min(1).max(600),
  tags: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  title: z.string().trim().min(1).max(240),
})

export const importBlogMarkdownSchema = z.object({
  branch: z.literal('valaxy').default('valaxy'),
  path: z.string().trim().min(1).max(1024),
  repository: z.literal('YunYouJun/yunyoujun.github.io').default('YunYouJun/yunyoujun.github.io'),
})

export const approvePublicationsSchema = z.object({
  expectedRevision: z.number().int().positive(),
  platforms: z.array(platformSchema).min(1).max(PLATFORM_IDS.length),
}).refine(value => new Set(value.platforms).size === value.platforms.length, {
  message: 'Publication platforms must be unique',
})

export const updateCampaignHandoffsSchema = z.object({
  expectedRevision: z.number().int().positive(),
  handoffs: z.array(campaignShareHandoffDraftSchema).max(20),
})

const campaignArchiveSelectionSchema = z.object({
  expectedCommitSha: z.string().regex(/^[a-f\d]{40}$/i),
  expectedRevision: z.number().int().positive(),
  handoffIds: z.array(z.string().regex(/^[a-z\d][a-z\d-]{0,63}$/u)).max(20).default([]),
  platforms: z.array(platformSchema).max(PLATFORM_IDS.length).default([]),
}).superRefine((value, context) => {
  if (!value.platforms.length && !value.handoffIds.length)
    context.addIssue({ code: 'custom', message: 'At least one archive deliverable must be selected' })
  if (new Set(value.platforms).size !== value.platforms.length)
    context.addIssue({ code: 'custom', message: 'Archive platforms must be unique', path: ['platforms'] })
  if (new Set(value.handoffIds).size !== value.handoffIds.length)
    context.addIssue({ code: 'custom', message: 'Archive handoff IDs must be unique', path: ['handoffIds'] })
})

export const previewCampaignArchiveSchema = campaignArchiveSelectionSchema

export const createCampaignArchiveSchema = campaignArchiveSelectionSchema.and(z.object({
  archiveId: z.string().trim().regex(/^\w[\w.-]{0,159}$/u),
  archiveVersion: z.string().regex(/^\d{4}\.\d{2}\.\d{2}\.[1-9]\d*$/u),
  bundleAssetId: z.string().trim().min(1).max(160),
  bundleSha256: z.string().regex(/^[a-f\d]{64}$/i),
  createdAt: z.iso.datetime({ offset: true }),
  supersedesArchiveId: z.string().trim().min(1).max(160).optional(),
}))

export const decideCampaignArchiveSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve') }),
  z.object({ decision: z.literal('reject'), reason: z.string().trim().min(1).max(600) }),
])

export const issueArchiveExecutionLeaseSchema = z.object({
  deliverableId: z.string().trim().min(1).max(160),
})

export const publicationReceiptSchema = z.object({
  contentId: z.string().trim().max(160).optional(),
  expectedRevision: z.number().int().positive(),
  publishedAt: z.iso.datetime({ offset: true }),
  url: z.url().max(2048),
})

export const publicationDispatchRequestSchema = z.object({
  confirmation: z.literal('publish-approved-x-pack'),
  expectedRevision: z.number().int().positive(),
  leaseId: z.string().uuid(),
})

export const publicationBrowserHandoffRequestSchema = z.object({
  confirmation: z.enum(['publish-approved-x-browser-handoff', 'publish-approved-bilibili-browser-handoff']),
  expectedRevision: z.number().int().positive(),
  leaseId: z.string().uuid(),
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

export const voiceoverGenerationReceiptSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('voiceover-generation'),
  audio: assetReferenceSchema.extend({
    kind: z.literal('audio'),
    sha256: z.string().regex(/^[a-f\d]{64}$/i),
  }),
  campaignId: z.string().trim().min(1).max(96),
  consentRef: z.string().trim().min(1).max(2048).optional(),
  durationMs: z.number().int().positive().max(24 * 60 * 60 * 1000),
  provider: z.object({
    id: z.enum(['elevenlabs', 'minimax']),
    model: z.string().trim().min(1).max(120),
    receipt: z.string().trim().min(1).max(600),
    speed: z.number().min(0.5).max(2),
    voiceId: z.string().trim().min(1).max(256),
    voiceKind: z.enum(['cloned', 'preset']),
  }),
  sourceRevision: z.number().int().positive(),
  timing: z.object({
    granularity: z.enum(['segment', 'word']),
    words: z.array(z.object({
      endMs: z.number().int().nonnegative(),
      startMs: z.number().int().nonnegative(),
      text: z.string().trim().min(1).max(160),
    })).max(20000),
  }),
  warnings: z.array(z.string().trim().min(1).max(600)).max(20),
}).superRefine((value, context) => {
  if (value.provider.voiceKind === 'cloned' && !value.consentRef) {
    context.addIssue({
      code: 'custom',
      message: 'A consent receipt is required for a cloned voice',
      path: ['consentRef'],
    })
  }
  if (value.provider.voiceKind === 'preset' && value.consentRef) {
    context.addIssue({
      code: 'custom',
      message: 'A preset voice must not claim a cloning consent receipt',
      path: ['consentRef'],
    })
  }
  let previousEndMs = 0
  value.timing.words.forEach((word, index) => {
    if (word.endMs <= word.startMs) {
      context.addIssue({
        code: 'custom',
        message: 'Timing end must be after timing start',
        path: ['timing', 'words', index, 'endMs'],
      })
    }
    if (word.startMs < previousEndMs) {
      context.addIssue({
        code: 'custom',
        message: 'Timing entries must be ordered and non-overlapping',
        path: ['timing', 'words', index, 'startMs'],
      })
    }
    if (word.endMs > value.durationMs) {
      context.addIssue({
        code: 'custom',
        message: 'Timing entry exceeds audio duration',
        path: ['timing', 'words', index, 'endMs'],
      })
    }
    previousEndMs = Math.max(previousEndMs, word.endMs)
  })
})

const recordingAssetSchema = assetReferenceSchema.extend({
  kind: z.enum(['audio', 'video']),
  sha256: z.string().regex(/^[a-f\d]{64}$/i),
})

export const recordingTakeReceiptSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('recording-take'),
  campaignId: z.string().trim().min(1).max(96),
  captureSource: recordingTakeSourceSnapshotSchema.optional(),
  durationMs: z.number().int().positive().max(24 * 60 * 60 * 1000),
  operations: z.array(recordingOperationSchema).max(12),
  original: recordingAssetSchema,
  processed: recordingAssetSchema.optional(),
  processor: z.object({
    id: z.literal('media-use'),
    receipt: z.string().trim().min(1).max(600),
    version: z.string().trim().min(1).max(120),
  }).optional(),
  quality: recordingQualitySchema,
  role: recordingRoleSchema,
  sourceRevision: z.number().int().positive(),
  status: recordingTakeStatusSchema,
  takeId: z.string().trim().min(1).max(160),
  transcriptRef: z.string().trim().min(1).max(2048).optional(),
  warnings: z.array(z.string().trim().min(1).max(600)).max(20),
}).superRefine((value, context) => {
  if (value.captureSource && value.role !== 'narration') {
    context.addIssue({
      code: 'custom',
      message: 'Script capture snapshots are only supported for narration takes',
      path: ['captureSource'],
    })
  }
  const expectedKind = value.role === 'narration' ? 'audio' : 'video'
  if (value.original.kind !== expectedKind) {
    context.addIssue({
      code: 'custom',
      message: `${value.role} takes require a ${expectedKind} source`,
      path: ['original', 'kind'],
    })
  }
  if (value.processed && value.processed.kind !== value.original.kind) {
    context.addIssue({
      code: 'custom',
      message: 'Processed recording must keep the source media kind',
      path: ['processed', 'kind'],
    })
  }
  if (value.processed?.assetId === value.original.assetId) {
    context.addIssue({
      code: 'custom',
      message: 'Processed recording must use a distinct immutable asset',
      path: ['processed', 'assetId'],
    })
  }
  if (value.operations.length > 0 && !value.processor) {
    context.addIssue({
      code: 'custom',
      message: 'Processed operations require a processor receipt',
      path: ['processor'],
    })
  }
  if (new Set(value.operations).size !== value.operations.length) {
    context.addIssue({
      code: 'custom',
      message: 'Recording operations must be unique',
      path: ['operations'],
    })
  }
  if (value.status !== 'captured' && !value.processor) {
    context.addIssue({
      code: 'custom',
      message: 'Technically processed or ready takes require a processor receipt',
      path: ['processor'],
    })
  }
  const mutatingOperations = value.operations.filter(operation => operation !== 'transcribe')
  if (mutatingOperations.length > 0 && !value.processed) {
    context.addIssue({
      code: 'custom',
      message: 'Mutating recording operations require a processed asset',
      path: ['processed'],
    })
  }
  if (value.status === 'captured' && (value.operations.length > 0 || value.processed)) {
    context.addIssue({
      code: 'custom',
      message: 'Captured takes cannot claim processing output',
      path: ['status'],
    })
  }
})

export const importCampaignCoversSchema = z.object({
  expectedRevision: z.number().int().positive(),
  receipt: campaignCoverReceiptSchema,
})

export const importVoiceoverGenerationSchema = z.object({
  expectedRevision: z.number().int().positive(),
  receipt: voiceoverGenerationReceiptSchema,
})

export const importRecordingTakeSchema = z.object({
  expectedRevision: z.number().int().positive(),
  receipt: recordingTakeReceiptSchema,
})

export const selectRecordingTakeSchema = z.object({
  expectedRevision: z.number().int().positive(),
  selected: z.boolean(),
})

/** Compact source snapshot plus immutable media references; no binary payloads. */
export const masterReceiptSchema = z.object({
  campaignId: z.string().trim().min(1).max(160),
  content: updateCampaignContentSchema,
  assets: z.array(assetReferenceSchema.required({ sha256: true })).min(1).max(100),
}).strict().superRefine((value, context) => {
  const ids = new Set(value.assets.map(asset => asset.assetId))
  if (ids.size !== value.assets.length)
    context.addIssue({ code: 'custom', message: 'Duplicate receipt asset IDs', path: ['assets'] })
  if (!value.content.videoPreviews.some(preview => preview.status === 'ready' && value.assets.some(asset => asset.kind === 'video' && asset.assetId === preview.assetId)))
    context.addIssue({ code: 'custom', message: 'A ready master preview must reference a video asset in the receipt', path: ['content', 'videoPreviews'] })
})
