import type {
  PLATFORM_IDS,
  PUBLICATION_FORMATS,
  RECEIPT_ARTIFACT_KINDS,
  RECEIPT_STATUSES,
} from './constants'
import type { CampaignReviewNote, ProductionTextSource, PublicationMeasurement, VideoProductionEvidence } from './production-types'

export type AssetKind = 'audio' | 'cover' | 'image' | 'subtitle' | 'video'

export type VoiceoverProviderId = 'elevenlabs' | 'minimax'

export type VoiceoverTimingGranularity = 'segment' | 'word'

export type VoiceoverVoiceKind = 'cloned' | 'preset'

export type RecordingOperation = 'compose' | 'denoise' | 'normalize' | 'proxy' | 'transcribe' | 'trim'

export type RecordingRole = 'camera' | 'narration' | 'screen'

export type RecordingTakeStatus = 'captured' | 'processed' | 'ready'

export type CampaignStage
  = | 'candidate'
    | 'queued'
    | 'draft'
    | 'prepared'
    | 'recorded'
    | 'published'
    | 'measuring'
    | 'archived'

export type CampaignWorkbenchView = 'planning' | 'production' | 'complete'

export type CampaignContentDocumentKind = 'brief' | 'script' | 'storyboard'

export type CampaignVideoAspectRatio = '16:9' | '9:16'

export type CampaignVideoPreviewStatus = 'draft' | 'preview' | 'ready'

export type CampaignVideoVariantStrategy = 'reframe'

export type ContentSeriesStatus = 'active' | 'paused' | 'archived'

export type PlatformId = (typeof PLATFORM_IDS)[number]

export type PublicationFormat = (typeof PUBLICATION_FORMATS)[number]

export type PublicationStatus = 'planned' | 'ready' | 'approved' | 'publishing' | 'published' | 'failed' | 'scheduled'

export type PublicationDispatchState = 'failed' | 'in_progress' | 'succeeded' | 'unknown'

export type ReceiptKind
  = | 'asset_attached'
    | 'campaign_created'
    | 'campaign_planning_updated'
    | 'campaign_started'
    | 'campaign_updated'
    | 'notification'
    | 'platform_feedback'
    | 'publication_approved'
    | 'publication_dispatch'
    | 'publication_pack_prepared'
    | 'publication_recorded'
    | 'series_created'
    | 'skill_run'

export type ReceiptArtifactKind = (typeof RECEIPT_ARTIFACT_KINDS)[number]

export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number]

export type SkillAvailability = 'planned' | 'ready'

export interface AssetReference {
  assetId: string
  kind: AssetKind
  label: string
  provider: 'drive'
  sha256?: string
}

export interface PublicationPack {
  artifactRef?: string
  assetIds: string[]
  body: string
  contentHash: string
  coverProjectRef?: string
  coverText?: string
  ctaText?: string
  ctaUrl?: string
  format?: PublicationFormat
  preparedAt: string
  source?: PublicationMarkdownSource
  sourceRevision: number
  summary: string
  tags: string[]
  title: string
}

export interface PublicationMarkdownSource {
  branch: string
  contentHash: string
  path: string
  provider: 'github'
  repository: string
  revision: string
}

export interface CampaignContentDocument {
  provenance?: ProductionTextSource
  artifactRef?: string
  contentHash: string
  kind: CampaignContentDocumentKind
  label: string
  markdown: string
  sourceRevision: number
}

export interface CampaignVideoPreview {
  production?: VideoProductionEvidence
  artifactRef: string
  aspectRatio: CampaignVideoAspectRatio
  assetId?: string
  contentHash: string
  durationMs: number
  id: string
  label: string
  previewUrl?: string
  sourceRevision: number
  status: CampaignVideoPreviewStatus
}

export interface CampaignVideoVariant {
  aspectRatio: CampaignVideoAspectRatio
  contentHash: string
  durationTargetMs: number
  id: string
  label: string
  notes: string[]
  platform: PlatformId
  sharedBeatIds: string[]
  sourcePreviewId: string
  sourceRevision: number
  strategy: CampaignVideoVariantStrategy
}

export interface CampaignContentSource {
  brief: CampaignContentDocument & { kind: 'brief' }
  contentHash: string
  script: CampaignContentDocument & { kind: 'script' }
  sourceRevision: number
  storyboard: CampaignContentDocument & { kind: 'storyboard' }
  updatedAt: string
  variants: CampaignVideoVariant[]
  videoPreviews: CampaignVideoPreview[]
}

export interface PublicationApproval {
  approvalId: string
  assetHashes: Record<string, string>
  approvedAt: string
  approvedBy: string
  campaignRevision: number
  expiresAt: string
  packHash: string
  platform: PlatformId
}

export interface PublicationDispatch {
  archiveId?: string
  adapter: 'x' | 'bilibili-browser' | 'douyin-browser' | 'xiaohongshu-browser'
  assetHashes: Record<string, string>
  attemptId: string
  completedAt?: string
  errorCode?: string
  errorMessage?: string
  packHash: string
  sourceRevision: number
  startedAt: string
  startedBy: string
  state: PublicationDispatchState
}

export interface Publication {
  scheduledAt?: string
  approval?: PublicationApproval
  contentId?: string
  dispatch?: PublicationDispatch
  pack?: PublicationPack
  platform: PlatformId
  publishedAt?: string
  reconciliation?: PublicationReconciliation
  status: PublicationStatus
  url?: string
}

/** Owner-verified publication fact; it does not grant permission to publish again. */
export interface PublicationReconciliation {
  archiveId?: string
  assetHashes: Record<string, string>
  packHash: string
  recordedAt: string
  recordedBy: string
  sourceRevision: number
}

export interface CampaignPublicationWave {
  id: string
  label: string
  platforms: PlatformId[]
}

export interface CampaignSeriesRef {
  episodeNumber?: number
  seriesId: string
}

export interface StudioProject {
  aliases: string[]
  canonicalUrl: string
  createdAt: string
  id: string
  revision: number
  title: string
  updatedAt: string
}

export interface Campaign {
  /** Historical Video Channels schedule, outside the supported dispatch targets. */
  channelSchedule?: { scheduledAt: string }
  measurements?: PublicationMeasurement[]
  reviewNotes?: CampaignReviewNote[]
  archivedFrom?: Exclude<CampaignStage, 'archived'>
  assets: AssetReference[]
  content?: CampaignContentSource
  createdAt: string
  id: string
  nextAction: string
  publicationQueue?: CampaignPublicationWave[]
  projectId?: string
  projectUrl: string
  promotionReason?: string
  publications: Publication[]
  queueRank?: number | null
  recording?: CampaignRecordingWorkflow
  revision: number
  series?: CampaignSeriesRef
  sourceCampaignId?: string
  stage: CampaignStage
  summary: string
  targetDate?: string | null
  targetPlatforms: PlatformId[]
  title: string
  updatedAt: string
}

export interface RecordingQuality {
  channels?: number
  frameRate?: number
  height?: number
  integratedLufs?: number
  sampleRateHz?: number
  truePeakDbtp?: number
  width?: number
}

export interface RecordingTakeSourceSnapshot {
  artifactRef: string
  contentHash: string
  recordedAt: string
  recovered?: boolean
  segmentId: string
  segmentTitle: string
  takeNumber: number
}

export interface RecordingTake {
  captureSource?: RecordingTakeSourceSnapshot
  durationMs: number
  id: string
  importedAt: string
  operations: RecordingOperation[]
  originalAssetId: string
  processedAssetId?: string
  processorReceipt?: string
  quality: RecordingQuality
  role: RecordingRole
  sourceRevision?: number
  status: RecordingTakeStatus
  transcriptRef?: string
  warnings: string[]
}

export interface CampaignRecordingWorkflow {
  selectedByRole: Partial<Record<RecordingRole, string>>
  takes: RecordingTake[]
}

export interface SeriesVoiceoverVoice {
  label: string
  speed: number
  voiceId: string
  voiceKind: VoiceoverVoiceKind
}

export interface SeriesVoiceoverProfile {
  defaultVoice: SeriesVoiceoverVoice
  longFormVoice?: SeriesVoiceoverVoice
  model: string
  provider: VoiceoverProviderId
}

export interface ContentSeries {
  createdAt: string
  defaultPlatforms: PlatformId[]
  id: string
  nextAction: string
  revision: number
  status: ContentSeriesStatus
  summary: string
  tagline: string
  title: string
  updatedAt: string
  voiceoverProfile?: SeriesVoiceoverProfile
}

export interface ReceiptOutput {
  label: string
  url?: string
  value: string
}

export interface ReceiptArtifact {
  kind: ReceiptArtifactKind
  platform?: PlatformId
  ref: string
}

interface StudioReceiptBase {
  artifacts: ReceiptArtifact[]
  coverGeneration?: CampaignCoverReceipt
  createdAt: string
  id: string
  invocationId?: string
  kind: ReceiptKind
  outputs: ReceiptOutput[]
  recordingTake?: RecordingTakeReceipt
  requiresApproval: boolean
  retryable: boolean
  retryGuidance?: string
  skillId?: string
  status: ReceiptStatus
  summary: string
  voiceoverGeneration?: VoiceoverGenerationReceipt
  warnings: string[]
}

export interface StudioReceipt extends StudioReceiptBase {
  campaignId?: string
  projectId?: string
  seriesId?: string
}

export interface CampaignCoverOutput {
  asset: AssetReference
  auditRef: string
  height: number
  platform: PlatformId
  templateId: string
  width: number
}

export interface CampaignCoverReceipt {
  schemaVersion: 1
  kind: 'campaign-cover-generation'
  campaignId: string
  generator: {
    id: 'everything-generator/cover-generator'
    version: string
  }
  manifestRef: string
  outputs: CampaignCoverOutput[]
  projectRef: string
  sourceRevision: number
  warnings: Array<{
    message: string
    platform?: PlatformId
  }>
}

export interface VoiceoverWord {
  endMs: number
  startMs: number
  text: string
}

export interface VoiceoverGenerationReceipt {
  schemaVersion: 1
  kind: 'voiceover-generation'
  audio: AssetReference & {
    kind: 'audio'
    sha256: string
  }
  campaignId: string
  consentRef?: string
  durationMs: number
  provider: {
    id: VoiceoverProviderId
    model: string
    receipt: string
    speed: number
    voiceId: string
    voiceKind: VoiceoverVoiceKind
  }
  sourceRevision: number
  timing: {
    granularity: VoiceoverTimingGranularity
    words: VoiceoverWord[]
  }
  warnings: string[]
}

export interface RecordingTakeReceipt {
  schemaVersion: 1
  kind: 'recording-take'
  campaignId: string
  captureSource?: RecordingTakeSourceSnapshot
  durationMs: number
  operations: RecordingOperation[]
  original: AssetReference & {
    kind: 'audio' | 'video'
    sha256: string
  }
  processed?: AssetReference & {
    kind: 'audio' | 'video'
    sha256: string
  }
  processor?: {
    id: 'media-use'
    receipt: string
    version: string
  }
  quality: RecordingQuality
  role: RecordingRole
  sourceRevision: number
  status: RecordingTakeStatus
  takeId: string
  transcriptRef?: string
  warnings: string[]
}

export type StudioStorageDriver = 'local' | 'memory'

export interface StudioSyncState {
  collection: string
  driver: StudioStorageDriver
  environment: string
  lastSyncedAt: string
  ready: boolean
}

export interface SkillRecipe {
  availability: SkillAvailability
  description: string
  id: string
  inputs: string[]
  outputs: string[]
  title: string
  trigger: string
}

export interface WorkbenchMetrics {
  activeCampaigns: number
  candidateCampaigns: number
  queuedCampaigns: number
  recordedLinks: number
  readyToPublish: number
}

export interface WorkbenchSnapshot {
  campaigns: Campaign[]
  metrics: WorkbenchMetrics
  projects: StudioProject[]
  receipts: StudioReceipt[]
  series: ContentSeries[]
  skills: SkillRecipe[]
  sync: StudioSyncState
}
