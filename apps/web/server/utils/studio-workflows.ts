import type {
  AssetReference,
  Campaign,
  CampaignCoverReceipt,
  CampaignPublicationWave,
  CampaignRecordingWorkflow,
  PlatformId,
  Publication,
  RecordingTake,
  RecordingTakeReceipt,
  RecordingTakeSourceSnapshot,
  VoiceoverGenerationReceipt,
} from '@yunyoujun/studio-core'
import type { PublicationPackInput } from './studio-factories'
import { randomUUID } from 'node:crypto'
import {
  buildXPublicationText,
  countXWeightedCharacters,
  getCampaignSourceRevision,
  getMissingPublicationPackFields,
  getPublicationQueueBlockers,
  getXiaohongshuAntiDiversionViolations,
  invalidatePublicationApprovals,
  isPublicationApprovedForPublish,
  isPublicationPackCurrent,
  isSocialDynamicPlatform,
  isXPublicationTextValid,
  PLATFORM_LABELS,
  resolveBilibiliVideoUrl,
} from '@yunyoujun/studio-core'
import { createError } from 'h3'
import { createPublicationApproval, createPublicationPack } from './studio-factories'

function assertRevision(campaign: Campaign, expectedRevision: number): void {
  if (campaign.revision !== expectedRevision) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Campaign changed in another session',
    })
  }
}

function findPublicationIndex(campaign: Campaign, platform: PlatformId): number {
  const index = campaign.publications.findIndex(publication => publication.platform === platform)
  if (index === -1)
    throw createError({ statusCode: 404, statusMessage: 'Publication target was not found' })
  return index
}

function getAssetHashes(campaign: Campaign, assetIds: string[]): Record<string, string> {
  if (new Set(assetIds).size !== assetIds.length)
    throw createError({ statusCode: 400, statusMessage: 'Publication assets must be unique' })

  return Object.fromEntries(assetIds.map((assetId) => {
    const asset = campaign.assets.find(candidate => candidate.assetId === assetId)
    if (!asset)
      throw createError({ statusCode: 400, statusMessage: `Asset ${assetId} is not attached to this campaign` })
    if (!asset.sha256)
      throw createError({ statusCode: 400, statusMessage: `Asset ${assetId} has no immutable SHA-256` })
    return [assetId, asset.sha256.toLowerCase()]
  }))
}

export function assertCampaignHasNoActiveDispatch(campaign: Campaign, platform?: PlatformId): void {
  const active = campaign.publications.find(publication => publication.status === 'publishing' && (!platform || publication.platform === platform))
  if (active) {
    throw createError({
      statusCode: 409,
      statusMessage: `${PLATFORM_LABELS[active.platform]} publication dispatch must be reconciled before changing the Campaign`,
    })
  }
}

function attachOrAssertRecordingAsset(assets: AssetReference[], asset: RecordingTakeReceipt['original']): void {
  const normalized = { ...asset, sha256: asset.sha256.toLowerCase() }
  const existing = assets.find(candidate => candidate.assetId === normalized.assetId)
  if (!existing) {
    assets.push(normalized)
    return
  }
  if (existing.kind !== normalized.kind || existing.provider !== normalized.provider || existing.sha256?.toLowerCase() !== normalized.sha256) {
    throw createError({
      statusCode: 409,
      statusMessage: `Recording asset ${normalized.assetId} conflicts with its existing immutable reference`,
    })
  }
}

function isSameRecordingSource(left: RecordingTakeSourceSnapshot, right: RecordingTakeSourceSnapshot): boolean {
  return left.artifactRef === right.artifactRef
    && left.contentHash.toLowerCase() === right.contentHash.toLowerCase()
    && left.recordedAt === right.recordedAt
    && (left.recovered ?? false) === (right.recovered ?? false)
    && left.segmentId === right.segmentId
    && left.segmentTitle === right.segmentTitle
    && left.takeNumber === right.takeNumber
}

function assertPlatformPackRequirements(campaign: Campaign, platform: PlatformId, input: PublicationPackInput): void {
  if (platform === 'bilibili' && !input.format) {
    throw createError({
      message: 'Bilibili publication pack must choose dynamic or video format',
      statusCode: 400,
    })
  }

  if (platform === 'x') {
    const text = buildXPublicationText(input)
    if (!isXPublicationTextValid(text)) {
      throw createError({
        statusCode: 400,
        statusMessage: `X publication text is ${countXWeightedCharacters(text)} weighted characters; the limit is 280`,
      })
    }
  }

  const missingFields = getMissingPublicationPackFields(platform, input)

  if (missingFields.length > 0) {
    throw createError({
      message: `${PLATFORM_LABELS[platform]} publication pack is missing or invalid: ${missingFields.join(', ')}`,
      statusCode: 400,
    })
  }

  if (platform === 'xiaohongshu') {
    const violations = getXiaohongshuAntiDiversionViolations(input, { includeCtaUrl: true })
    if (violations.length > 0) {
      const summary = violations.map(item => `${item.field}(${item.reason}: ${item.match})`).join(', ')
      throw createError({
        message: `${PLATFORM_LABELS[platform]} publication pack violates anti-diversion rules: ${summary}`,
        statusCode: 400,
      })
    }
  }

  if ((platform !== 'bilibili' && !isSocialDynamicPlatform(platform)) || !input.format)
    return

  const allowedKinds = input.format === 'dynamic'
    ? new Set<AssetReference['kind']>(['cover', 'image'])
    : new Set<AssetReference['kind']>(['cover', 'video'])
  const incompatibleAsset = input.assetIds
    .map(assetId => campaign.assets.find(asset => asset.assetId === assetId))
    .find(asset => asset && !allowedKinds.has(asset.kind))

  if (incompatibleAsset) {
    throw createError({
      message: `${PLATFORM_LABELS[platform]} ${input.format} does not support ${incompatibleAsset.kind} asset ${incompatibleAsset.assetId}`,
      statusCode: 400,
    })
  }
}

export function attachCampaignAsset(
  campaign: Campaign,
  expectedRevision: number,
  asset: AssetReference,
): Pick<Campaign, 'assets' | 'publications'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  if (!asset.sha256)
    throw createError({ statusCode: 400, statusMessage: 'Asset SHA-256 is required' })
  if (campaign.assets.some(candidate => candidate.assetId === asset.assetId))
    throw createError({ statusCode: 409, statusMessage: 'Asset is already attached to this campaign' })

  return {
    assets: [...campaign.assets, { ...asset, sha256: asset.sha256?.toLowerCase() }],
    publications: invalidatePublicationApprovals(campaign.publications),
  }
}

export function prepareCampaignPublication(
  campaign: Campaign,
  expectedRevision: number,
  platform: PlatformId,
  input: PublicationPackInput,
  now = new Date(),
): Pick<Campaign, 'nextAction' | 'publications'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign, platform)
  const index = findPublicationIndex(campaign, platform)
  assertPlatformPackRequirements(campaign, platform, input)
  getAssetHashes(campaign, input.assetIds)

  const publications = [...campaign.publications]
  const current = publications[index] as Publication
  if (current.status === 'published')
    throw createError({ statusCode: 409, statusMessage: '已发布的平台记录已锁定，无法直接覆盖发布包。' })
  const { approval: _approval, dispatch: _dispatch, ...unapproved } = current
  publications[index] = {
    ...unapproved,
    pack: createPublicationPack(input, getCampaignSourceRevision(campaign), now),
    status: 'ready',
  }

  return {
    nextAction: '核对平台发布包，并完成一次明确的人工批准',
    publications,
  }
}

export function updateCampaignDistribution(
  campaign: Campaign,
  expectedRevision: number,
  publicationQueue: CampaignPublicationWave[],
): Pick<Campaign, 'nextAction' | 'publicationQueue' | 'publications' | 'targetPlatforms'> {
  assertRevision(campaign, expectedRevision)

  const waveIds = publicationQueue.map(wave => wave.id)
  const targetPlatforms = publicationQueue.flatMap(wave => wave.platforms)
  if (!publicationQueue.length || new Set(waveIds).size !== waveIds.length || new Set(targetPlatforms).size !== targetPlatforms.length) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Publication queue waves and platforms must be unique',
    })
  }

  if (campaign.publications.some(publication => publication.status === 'publishing' && !targetPlatforms.includes(publication.platform)))
    throw createError({ statusCode: 409, statusMessage: '提交中的平台必须保留在发布队列中，待结果核实后才能移除。' })

  const publicationByPlatform = new Map(campaign.publications.map(publication => [publication.platform, publication]))
  const requiredPublications = targetPlatforms.map(platform => publicationByPlatform.get(platform) ?? {
    platform,
    status: 'planned' as const,
  })
  const optionalPublications = campaign.publications.filter(publication => !targetPlatforms.includes(publication.platform))

  return {
    nextAction: campaign.publications.some(publication => publication.status === 'publishing')
      ? campaign.nextAction
      : '核对新增平台发布包，并按队列完成明确的人工批准',
    publicationQueue,
    publications: [...requiredPublications, ...optionalPublications].flatMap(publication => publication.status === 'publishing'
      ? [publication]
      : invalidatePublicationApprovals([publication])),
    targetPlatforms,
  }
}

export function importCampaignCovers(
  campaign: Campaign,
  expectedRevision: number,
  receipt: CampaignCoverReceipt,
  now = new Date(),
): Pick<Campaign, 'assets' | 'nextAction' | 'publications'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  if (receipt.campaignId !== campaign.id)
    throw createError({ statusCode: 400, statusMessage: 'Cover receipt belongs to another campaign' })
  if (receipt.sourceRevision !== getCampaignSourceRevision(campaign))
    throw createError({ statusCode: 409, statusMessage: 'Cover receipt was generated from another content source revision' })

  const outputPlatforms = receipt.outputs.map(output => output.platform)
  if (new Set(outputPlatforms).size !== outputPlatforms.length)
    throw createError({ statusCode: 400, statusMessage: 'Cover receipt platforms must be unique' })
  const outputAssetIds = receipt.outputs.map(output => output.asset.assetId)
  if (new Set(outputAssetIds).size !== outputAssetIds.length)
    throw createError({ statusCode: 400, statusMessage: 'Cover receipt assets must be unique' })

  const assets = [...campaign.assets]
  const publications = invalidatePublicationApprovals(campaign.publications)

  for (const output of receipt.outputs) {
    if (output.asset.kind !== 'cover' || !output.asset.sha256)
      throw createError({ statusCode: 400, statusMessage: 'Generated cover assets must include a SHA-256' })
    if (assets.some(asset => asset.assetId === output.asset.assetId))
      throw createError({ statusCode: 409, statusMessage: `Asset ${output.asset.assetId} is already attached to this campaign` })

    const publicationIndex = publications.findIndex(publication => publication.platform === output.platform)
    if (publicationIndex === -1)
      throw createError({ statusCode: 400, statusMessage: `${output.platform} is not a campaign publication target` })
    const publication = publications[publicationIndex]
    if (!publication?.pack)
      throw createError({ statusCode: 409, statusMessage: `${output.platform} publication pack must be prepared before generating covers` })

    assets.push({ ...output.asset, sha256: output.asset.sha256.toLowerCase() })
    publications[publicationIndex] = {
      ...publication,
      pack: createPublicationPack({
        artifactRef: receipt.manifestRef,
        assetIds: [...new Set([
          ...publication.pack.assetIds.filter(assetId => !campaign.assets.some(asset => asset.assetId === assetId && asset.kind === 'cover')),
          output.asset.assetId,
        ])],
        body: publication.pack.body,
        coverProjectRef: receipt.projectRef,
        ...(publication.pack.coverText ? { coverText: publication.pack.coverText } : {}),
        ...(publication.pack.ctaText ? { ctaText: publication.pack.ctaText } : {}),
        ...(publication.pack.ctaUrl ? { ctaUrl: publication.pack.ctaUrl } : {}),
        ...(publication.pack.format ? { format: publication.pack.format } : {}),
        summary: publication.pack.summary,
        tags: publication.pack.tags,
        title: publication.pack.title,
      }, getCampaignSourceRevision(campaign), now),
      status: 'ready',
    }
  }

  return {
    assets,
    nextAction: '核对各平台封面与审计报告，并完成一次明确的人工批准',
    publications,
  }
}

export function importCampaignVoiceover(
  campaign: Campaign,
  expectedRevision: number,
  receipt: VoiceoverGenerationReceipt,
): Pick<Campaign, 'assets' | 'nextAction' | 'publications'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  if (receipt.campaignId !== campaign.id)
    throw createError({ statusCode: 400, statusMessage: 'Voiceover receipt belongs to another campaign' })
  if (receipt.sourceRevision !== getCampaignSourceRevision(campaign))
    throw createError({ statusCode: 409, statusMessage: 'Voiceover receipt was generated from another content source revision' })
  if (receipt.audio.kind !== 'audio' || !receipt.audio.sha256)
    throw createError({ statusCode: 400, statusMessage: 'Generated voiceover must include an audio asset with SHA-256' })
  if (campaign.assets.some(asset => asset.assetId === receipt.audio.assetId))
    throw createError({ statusCode: 409, statusMessage: `Asset ${receipt.audio.assetId} is already attached to this campaign` })
  if (receipt.provider.voiceKind === 'cloned' && !receipt.consentRef)
    throw createError({ statusCode: 400, statusMessage: 'Cloned voiceover must include a consent receipt' })

  return {
    assets: [
      ...campaign.assets,
      { ...receipt.audio, sha256: receipt.audio.sha256.toLowerCase() },
    ],
    nextAction: '试听正式旁白、核对读音与字幕时间轴，再进入成片渲染',
    publications: invalidatePublicationApprovals(campaign.publications),
  }
}

export function importCampaignRecordingTake(
  campaign: Campaign,
  expectedRevision: number,
  receipt: RecordingTakeReceipt,
  now = new Date(),
): Pick<Campaign, 'assets' | 'nextAction' | 'publications' | 'recording'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  if (receipt.campaignId !== campaign.id)
    throw createError({ statusCode: 400, statusMessage: 'Recording take receipt belongs to another campaign' })
  if (receipt.sourceRevision !== getCampaignSourceRevision(campaign))
    throw createError({ statusCode: 409, statusMessage: 'Recording take was processed from another content source revision' })

  const assets = [...campaign.assets]
  attachOrAssertRecordingAsset(assets, receipt.original)
  if (receipt.processed)
    attachOrAssertRecordingAsset(assets, receipt.processed)

  const recording: CampaignRecordingWorkflow = campaign.recording
    ? { selectedByRole: { ...campaign.recording.selectedByRole }, takes: [...campaign.recording.takes] }
    : { selectedByRole: {}, takes: [] }
  const existingIndex = recording.takes.findIndex(take => take.id === receipt.takeId)
  const existing = existingIndex === -1 ? undefined : recording.takes[existingIndex]
  if (existing && (existing.role !== receipt.role || existing.originalAssetId !== receipt.original.assetId)) {
    throw createError({ statusCode: 409, statusMessage: 'Recording take identity cannot be changed' })
  }
  if (existing?.sourceRevision !== undefined && (campaign.content || existing.captureSource) && existing.sourceRevision !== receipt.sourceRevision) {
    throw createError({ statusCode: 409, statusMessage: 'Recording take source revision cannot be changed' })
  }
  if (existing?.captureSource && receipt.captureSource && !isSameRecordingSource(existing.captureSource, receipt.captureSource)) {
    throw createError({ statusCode: 409, statusMessage: 'Recording take capture source cannot be changed' })
  }
  const captureSource = existing?.captureSource ?? receipt.captureSource
  if (captureSource) {
    if (receipt.role !== 'narration')
      throw createError({ statusCode: 400, statusMessage: 'Script capture snapshots are only supported for narration takes' })
    const script = campaign.content?.script
    if (!script || script.sourceRevision !== receipt.sourceRevision || script.artifactRef !== captureSource.artifactRef || script.contentHash.toLowerCase() !== captureSource.contentHash.toLowerCase()) {
      throw createError({ statusCode: 409, statusMessage: 'Recording take capture source does not match the current adopted script' })
    }
  }

  const statusRank = { captured: 0, processed: 1, ready: 2 } as const
  if (existing && statusRank[receipt.status] < statusRank[existing.status]) {
    throw createError({ statusCode: 409, statusMessage: 'Recording take cannot move back to an earlier processing state' })
  }

  const take: RecordingTake = {
    ...(captureSource ? { captureSource: { ...captureSource, contentHash: captureSource.contentHash.toLowerCase() } } : {}),
    durationMs: receipt.durationMs,
    id: receipt.takeId,
    importedAt: now.toISOString(),
    operations: receipt.operations,
    originalAssetId: receipt.original.assetId,
    ...(receipt.processed ? { processedAssetId: receipt.processed.assetId } : {}),
    ...(receipt.processor ? { processorReceipt: receipt.processor.receipt } : {}),
    quality: receipt.quality,
    role: receipt.role,
    sourceRevision: receipt.sourceRevision,
    status: receipt.status,
    ...(receipt.transcriptRef ? { transcriptRef: receipt.transcriptRef } : {}),
    warnings: receipt.warnings,
  }

  if (existingIndex === -1)
    recording.takes.push(take)
  else
    recording.takes.splice(existingIndex, 1, take)

  return {
    assets,
    nextAction: receipt.status === 'ready'
      ? 'A/B 试听或预览录制 Take，确认后选择为当前剪辑输入'
      : '继续完成录制 Take 的体检、无损处理与字幕转写',
    publications: invalidatePublicationApprovals(campaign.publications),
    recording,
  }
}

export function setCampaignRecordingTakeSelection(
  campaign: Campaign,
  expectedRevision: number,
  takeId: string,
  selected: boolean,
): Pick<Campaign, 'nextAction' | 'publications' | 'recording' | 'stage'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  const recording = campaign.recording
  if (!recording)
    throw createError({ statusCode: 404, statusMessage: 'Campaign has no recording takes' })
  const take = recording.takes.find(candidate => candidate.id === takeId)
  if (!take)
    throw createError({ statusCode: 404, statusMessage: 'Recording take was not found' })
  if (selected && take.status !== 'ready')
    throw createError({ statusCode: 409, statusMessage: 'Only a technically ready recording take can be selected' })
  if (!selected && recording.selectedByRole[take.role] !== take.id)
    throw createError({ statusCode: 409, statusMessage: 'Recording take is not currently selected' })

  const selectedByRole = { ...recording.selectedByRole }
  if (selected)
    selectedByRole[take.role] = take.id
  else
    delete selectedByRole[take.role]

  const nextAction = selected
    ? take.role === 'narration'
      ? '使用已选真人旁白重排字幕并渲染一版待审成片'
      : '将已选视频 Take 纳入非破坏性剪辑并渲染预览'
    : '重新选择一个技术检查通过的录制 Take'

  return {
    nextAction,
    publications: invalidatePublicationApprovals(campaign.publications),
    recording: { ...recording, selectedByRole },
    stage: selected ? 'recorded' : campaign.stage,
  }
}

export function approveCampaignPublications(
  campaign: Campaign,
  expectedRevision: number,
  platforms: PlatformId[],
  approvedBy: string,
  options: { now?: Date, ttlMs?: number } = {},
): Pick<Campaign, 'nextAction' | 'publications'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign)
  const approvalId = `approval-${randomUUID()}`
  const campaignRevision = campaign.revision + 1
  const selected = new Set(platforms)
  const unapprovedPublications = invalidatePublicationApprovals(campaign.publications)

  for (const platform of platforms) {
    const blockers = getPublicationQueueBlockers(campaign, platform)
    if (blockers.length > 0) {
      throw createError({
        statusCode: 409,
        statusMessage: `${PLATFORM_LABELS[platform]} 尚未启动：请先完成 ${blockers.map(blocker => PLATFORM_LABELS[blocker]).join('、')} 的发布，或调整发布顺序。`,
      })
    }
  }

  const publications = unapprovedPublications.map((publication) => {
    if (!selected.has(publication.platform))
      return publication
    if (!publication.pack)
      throw createError({ statusCode: 400, statusMessage: `${publication.platform} publication pack is not ready` })
    if (!isPublicationPackCurrent(campaign, publication))
      throw createError({ statusCode: 409, statusMessage: `${publication.platform} publication pack belongs to an older content source revision` })
    if (publication.status !== 'ready' && publication.status !== 'approved')
      throw createError({ statusCode: 409, statusMessage: `${publication.platform} publication cannot be approved from ${publication.status}` })

    return {
      ...publication,
      approval: createPublicationApproval({
        approvedBy,
        assetHashes: getAssetHashes(campaign, publication.pack.assetIds),
        campaignRevision,
        packHash: publication.pack.contentHash,
        platform: publication.platform,
      }, {
        approvalId,
        now: options.now,
        ttlMs: options.ttlMs,
      }),
      status: 'approved' as const,
    }
  })

  return {
    nextAction: '在批准有效期内执行发布；任何内容变更都必须重新批准',
    publications,
  }
}

export function beginCampaignPublicationDispatch(
  campaign: Campaign,
  expectedRevision: number,
  platform: PlatformId,
  startedBy: string,
  options: { archiveId?: string, attemptId?: string, now?: Date, ttlMs?: number } = {},
): Pick<Campaign, 'nextAction' | 'publications'> {
  assertRevision(campaign, expectedRevision)
  assertCampaignHasNoActiveDispatch(campaign, platform)
  if (!['x', 'bilibili', 'douyin', 'xiaohongshu'].includes(platform))
    throw createError({ statusCode: 400, statusMessage: `${PLATFORM_LABELS[platform]} has no publication adapter` })

  const index = findPublicationIndex(campaign, platform)
  const current = campaign.publications[index] as Publication
  const blockers = getPublicationQueueBlockers(campaign, platform)
  if (blockers.length > 0) {
    throw createError({
      statusCode: 409,
      statusMessage: `${PLATFORM_LABELS[platform]} 尚未启动：请先完成 ${blockers.map(blocker => PLATFORM_LABELS[blocker]).join('、')} 的发布，或调整发布顺序。`,
    })
  }
  if (!current.pack)
    throw createError({ statusCode: 400, statusMessage: `${platform} publication pack is not ready` })
  if (!isPublicationPackCurrent(campaign, current))
    throw createError({ statusCode: 409, statusMessage: `${platform} publication pack belongs to an older content source revision` })
  if (current.status !== 'ready')
    throw createError({ statusCode: 409, statusMessage: `${platform} publication cannot be dispatched from ${current.status}` })

  const now = options.now ?? new Date()
  const attemptId = options.attemptId ?? `dispatch-${randomUUID()}`
  const assetHashes = getAssetHashes(campaign, current.pack.assetIds)
  const publications = [...campaign.publications]
  publications[index] = {
    ...current,
    dispatch: {
      ...(options.archiveId ? { archiveId: options.archiveId } : {}),
      adapter: platform === 'douyin' ? 'douyin-browser' : platform === 'xiaohongshu' ? 'xiaohongshu-browser' : platform === 'bilibili' ? 'bilibili-browser' : 'x',
      assetHashes,
      attemptId,
      packHash: current.pack.contentHash,
      sourceRevision: current.pack.sourceRevision,
      startedAt: now.toISOString(),
      startedBy,
      state: 'in_progress',
    },
    status: 'publishing',
  }

  return {
    nextAction: `${PLATFORM_LABELS[platform]} 发布正在执行；结果写回前禁止修改该平台内容或重复提交`,
    publications,
  }
}

export type CampaignPublicationDispatchResult = {
  contentId: string
  outcome: 'published'
  publishedAt: string
  url: string
} | {
  errorCode: string
  errorMessage: string
  outcome: 'failed' | 'unknown'
}

export function finishCampaignPublicationDispatch(
  campaign: Campaign,
  expectedRevision: number,
  platform: PlatformId,
  attemptId: string,
  result: CampaignPublicationDispatchResult,
  now = new Date(),
): Pick<Campaign, 'nextAction' | 'publications' | 'stage'> {
  assertRevision(campaign, expectedRevision)
  const index = findPublicationIndex(campaign, platform)
  const current = campaign.publications[index] as Publication
  if (current.status !== 'publishing' || !current.pack || !current.dispatch)
    throw createError({ statusCode: 409, statusMessage: `${platform} publication has no active dispatch` })
  if (current.dispatch.attemptId !== attemptId)
    throw createError({ statusCode: 409, statusMessage: `${platform} publication dispatch attempt does not match` })
  if (
    current.dispatch.packHash !== current.pack.contentHash
    || current.dispatch.sourceRevision !== current.pack.sourceRevision
    || Object.entries(current.dispatch.assetHashes).some(([assetId, sha256]) => {
      return campaign.assets.find(asset => asset.assetId === assetId)?.sha256?.toLowerCase() !== sha256.toLowerCase()
    })
  ) {
    throw createError({ statusCode: 409, statusMessage: `${platform} publication changed while dispatching` })
  }

  const publications = [...campaign.publications]
  if (result.outcome === 'published') {
    publications[index] = {
      ...current,
      contentId: result.contentId,
      dispatch: {
        ...current.dispatch,
        completedAt: now.toISOString(),
        state: 'succeeded',
      },
      publishedAt: result.publishedAt,
      status: 'published',
      url: result.url,
    }
    const allPublished = publications.every(publication => publication.status === 'published')
    const campaignAfterPublication = { ...campaign, publications }
    const unlockedPlatforms = publications
      .filter(publication => publication.status !== 'published')
      .filter(publication => getPublicationQueueBlockers(campaignAfterPublication, publication.platform).length === 0)
      .map(publication => PLATFORM_LABELS[publication.platform])
    return {
      nextAction: allPublished
        ? '安排 24 小时首轮反馈采集'
        : unlockedPlatforms.length > 0
          ? `下一波已解锁：准备并确认 ${unlockedPlatforms.join(' / ')}`
          : '继续完成当前波次发布并登记链接',
      publications,
      stage: allPublished ? 'published' : campaign.stage,
    }
  }

  publications[index] = {
    ...current,
    dispatch: {
      ...current.dispatch,
      completedAt: now.toISOString(),
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
      state: result.outcome,
    },
    status: result.outcome === 'unknown' ? 'publishing' : 'failed',
  }
  return {
    nextAction: result.outcome === 'unknown'
      ? `${PLATFORM_LABELS[platform]} 发布结果未知：先核对平台稿件并登记 URL，禁止自动重试该平台；后续波次保持锁定`
      : `${PLATFORM_LABELS[platform]} 发布失败：修复后重新发起人工确认；后续波次保持锁定`,
    publications,
    stage: campaign.stage,
  }
}

export function recordCampaignPublication(
  campaign: Campaign,
  expectedRevision: number,
  platform: PlatformId,
  input: { contentId?: string, publishedAt: string, url: string },
  now = new Date(),
  options: { archiveAuthorized?: boolean } = {},
): Pick<Campaign, 'nextAction' | 'publications' | 'stage'> {
  assertRevision(campaign, expectedRevision)
  const index = findPublicationIndex(campaign, platform)
  const current = campaign.publications[index] as Publication

  if (platform === 'bilibili' && current.pack?.format === 'video') {
    const resolved = resolveBilibiliVideoUrl(input.url)
    if (!resolved || (input.contentId && input.contentId !== resolved.contentId))
      throw createError({ statusCode: 400, statusMessage: 'A matching canonical Bilibili BV video URL is required' })
    input = { ...input, ...resolved }
  }

  if (current.status !== 'published' && !options.archiveAuthorized) {
    const approval = isPublicationApprovedForPublish(campaign, platform, now)
    if (!approval.approved) {
      throw createError({
        statusCode: 409,
        statusMessage: `Publication approval is not valid: ${approval.reason}`,
      })
    }
  }

  const publications = [...campaign.publications]
  publications[index] = {
    ...current,
    ...input,
    ...(current.dispatch
      ? {
          dispatch: {
            ...current.dispatch,
            completedAt: now.toISOString(),
            state: 'succeeded' as const,
          },
        }
      : {}),
    status: 'published',
  }
  const allPublished = publications.every(publication => publication.status === 'published')
  const campaignAfterPublication = { ...campaign, publications }
  const unlockedPlatforms = publications
    .filter(publication => publication.status !== 'published')
    .filter(publication => getPublicationQueueBlockers(campaignAfterPublication, publication.platform).length === 0)
    .map(publication => PLATFORM_LABELS[publication.platform])

  return {
    nextAction: allPublished
      ? '安排 24 小时首轮反馈采集'
      : unlockedPlatforms.length > 0
        ? `下一波已解锁：准备并确认 ${unlockedPlatforms.join(' / ')}`
        : '继续完成当前波次发布并登记链接',
    publications,
    stage: allPublished ? 'published' : campaign.stage,
  }
}
