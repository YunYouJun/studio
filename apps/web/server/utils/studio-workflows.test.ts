import type { Campaign, CampaignCoverReceipt, RecordingTakeReceipt, VoiceoverGenerationReceipt } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { createCampaignContentSource } from './studio-factories'
import {
  approveCampaignPublications,
  attachCampaignAsset,
  beginCampaignPublicationDispatch,
  finishCampaignPublicationDispatch,
  importCampaignCovers,
  importCampaignRecordingTake,
  importCampaignVoiceover,
  prepareCampaignPublication,
  recordCampaignPublication,
  setCampaignRecordingTakeSelection,
  updateCampaignDistribution,
} from './studio-workflows'

function createCampaign(): Campaign {
  return {
    assets: [{
      assetId: 'drive-ak-ui-video',
      kind: 'video',
      label: '45 second demo',
      provider: 'drive',
      sha256: 'a'.repeat(64),
    }],
    createdAt: '2026-08-05T00:00:00.000Z',
    id: 'ak-ui-launch',
    nextAction: 'Prepare publication packs',
    projectUrl: 'https://github.com/YunYouJun/ak-ui',
    publications: [{ platform: 'x', status: 'planned' }],
    revision: 3,
    stage: 'recorded',
    summary: 'Arknights-inspired CSS interface modules.',
    targetPlatforms: ['x'],
    title: 'ak-ui launch',
    updatedAt: '2026-08-05T00:00:00.000Z',
  }
}

function createBilibiliDynamicCampaign(): Campaign {
  return {
    ...createCampaign(),
    assets: [
      {
        assetId: 'drive-slide-1',
        kind: 'image',
        label: 'Agent Skill',
        provider: 'drive',
        sha256: 'b'.repeat(64),
      },
      {
        assetId: 'drive-slide-2',
        kind: 'image',
        label: 'Integration paths',
        provider: 'drive',
        sha256: 'c'.repeat(64),
      },
      {
        assetId: 'drive-demo-video',
        kind: 'video',
        label: 'Demo video',
        provider: 'drive',
        sha256: 'd'.repeat(64),
      },
    ],
    publications: [{ platform: 'bilibili', status: 'planned' }],
    targetPlatforms: ['bilibili'],
  }
}

function createSocialDynamicCampaign(platform: 'qzone' | 'wechat_moments'): Campaign {
  return {
    ...createBilibiliDynamicCampaign(),
    publications: [{ platform, status: 'planned' }],
    targetPlatforms: [platform],
  }
}

function createRecordingCampaign(): Campaign {
  return {
    ...createCampaign(),
    content: createCampaignContentSource({
      brief: { label: 'Brief', markdown: 'A product introduction' },
      script: { artifactRef: 'git://content/campaigns/ak-ui/script.md', label: 'Script', markdown: '# Opening\nWelcome to AK UI.' },
      storyboard: { label: 'Storyboard', markdown: 'Show the product.' },
      variants: [],
      videoPreviews: [],
    }, 3),
  }
}

function createCapturedRecordingReceipt(campaign: Campaign): RecordingTakeReceipt {
  const script = campaign.content!.script
  return {
    schemaVersion: 1,
    kind: 'recording-take',
    campaignId: campaign.id,
    captureSource: {
      artifactRef: script.artifactRef!,
      contentHash: script.contentHash,
      recordedAt: '2026-10-07T01:00:00.000Z',
      segmentId: 'opening',
      segmentTitle: 'Opening',
      takeNumber: 2,
    },
    durationMs: 10000,
    operations: [],
    original: { assetId: 'drive-narration-take', kind: 'audio', label: 'Opening take 2', provider: 'drive', sha256: 'b'.repeat(64) },
    quality: {},
    role: 'narration',
    sourceRevision: script.sourceRevision,
    status: 'captured',
    takeId: 'narration-opening-take-2',
    warnings: [],
  }
}

describe('recording capture source integrity', () => {
  it('retains the captured script and take metadata when later processing omits the snapshot', () => {
    const campaign = createRecordingCampaign()
    const receipt = createCapturedRecordingReceipt(campaign)
    const imported = importCampaignRecordingTake(campaign, campaign.revision, receipt)
    expect(imported.recording.takes[0]).toMatchObject({ captureSource: receipt.captureSource, sourceRevision: 3 })

    const next = { ...campaign, ...imported, revision: 4 }
    const processed = importCampaignRecordingTake(next, next.revision, {
      ...receipt,
      captureSource: undefined,
      operations: ['transcribe'],
      processor: { id: 'media-use', receipt: 'media-use:transcribe:opening', version: '1' },
      status: 'ready',
      transcriptRef: 'drive://opening/transcript.json',
    })
    expect(processed.recording.takes[0]).toMatchObject({ captureSource: receipt.captureSource, sourceRevision: 3, status: 'ready' })
  })

  it.each([
    { artifactRef: 'git://content/another-script.md' },
    { contentHash: 'f'.repeat(64) },
  ])('rejects capture metadata that does not match the adopted script: %j', (patch) => {
    const campaign = createRecordingCampaign()
    const receipt = createCapturedRecordingReceipt(campaign)
    expect(() => importCampaignRecordingTake(campaign, campaign.revision, {
      ...receipt,
      captureSource: { ...receipt.captureSource!, ...patch },
    })).toThrow('capture source does not match the current adopted script')
  })

  it('requires the captured script to exist and belong to the adopted source revision', () => {
    const campaign = createRecordingCampaign()
    const receipt = createCapturedRecordingReceipt(campaign)
    expect(() => importCampaignRecordingTake({ ...campaign, content: undefined }, campaign.revision, receipt))
      .toThrow('capture source does not match the current adopted script')
    const misaligned = { ...campaign, content: { ...campaign.content!, script: { ...campaign.content!.script, sourceRevision: 2 } } }
    expect(() => importCampaignRecordingTake(misaligned, campaign.revision, receipt))
      .toThrow('capture source does not match the current adopted script')
    expect(() => importCampaignRecordingTake(campaign, campaign.revision, { ...receipt, sourceRevision: 2 }))
      .toThrow('another content source revision')
  })

  it.each([
    { artifactRef: 'git://content/another-script.md' },
    { contentHash: 'f'.repeat(64) },
    { segmentId: 'closing' },
    { segmentTitle: 'Closing' },
    { takeNumber: 3 },
    { recordedAt: '2026-10-07T02:00:00.000Z' },
    { recovered: true },
  ])('rejects replacing a stored capture snapshot: %j', (patch) => {
    const campaign = createRecordingCampaign()
    const receipt = createCapturedRecordingReceipt(campaign)
    const next = { ...campaign, ...importCampaignRecordingTake(campaign, campaign.revision, receipt), revision: 4 }
    expect(() => importCampaignRecordingTake(next, next.revision, {
      ...receipt,
      captureSource: { ...receipt.captureSource!, ...patch },
    })).toThrow('capture source cannot be changed')
  })

  it.each([true, false])('rejects rebinding an existing take to a new source revision, snapshot included: %s', (includeSnapshot) => {
    const campaign = createRecordingCampaign()
    const receipt = createCapturedRecordingReceipt(campaign)
    const imported = importCampaignRecordingTake(campaign, campaign.revision, receipt)
    const next = {
      ...campaign,
      ...imported,
      content: { ...campaign.content!, sourceRevision: 4, script: { ...campaign.content!.script, sourceRevision: 4 } },
      revision: 5,
    }
    expect(() => importCampaignRecordingTake(next, next.revision, {
      ...receipt,
      captureSource: includeSnapshot ? receipt.captureSource : undefined,
      sourceRevision: 4,
    })).toThrow('source revision cannot be changed')
  })

  it('checks the stored snapshot even if a processing receipt omits it', () => {
    const campaign = createRecordingCampaign()
    const receipt = createCapturedRecordingReceipt(campaign)
    const imported = importCampaignRecordingTake(campaign, campaign.revision, receipt)
    const next = {
      ...campaign,
      ...imported,
      content: { ...campaign.content!, script: { ...campaign.content!.script, contentHash: 'f'.repeat(64) } },
      revision: 4,
    }
    expect(() => importCampaignRecordingTake(next, next.revision, { ...receipt, captureSource: undefined }))
      .toThrow('capture source does not match the current adopted script')
  })
})

describe('studio publication workflow', () => {
  function createPreparedXiaohongshuCampaign(): Campaign {
    const campaign = {
      ...createCampaign(),
      publications: [{ platform: 'xiaohongshu' as const, status: 'planned' as const }],
      targetPlatforms: ['xiaohongshu' as const],
    }
    const prepared = prepareCampaignPublication(campaign, 3, 'xiaohongshu', {
      assetIds: ['drive-ak-ui-video'],
      body: '一套可审计的创作者发布工作流。',
      coverText: '我把发布流程做成了工作台',
      ctaText: '你最想先看到哪个工作流？',
      format: 'video-note',
      summary: '核对首帧、正文事实和互动问题',
      tags: ['独立开发', '创作工具'],
      title: '我为自己的内容发布做了一个工作台',
    }, new Date('2026-08-05T00:30:00.000Z'))

    return { ...campaign, publications: prepared.publications, revision: 4 }
  }

  it('allows editing another platform without changing an active publication', () => {
    const campaign = createPreparedXiaohongshuCampaign()
    const active = { platform: 'douyin' as const, status: 'publishing' as const }
    campaign.publications.push(active)
    const pack = campaign.publications[0]!.pack!
    const update = prepareCampaignPublication(campaign, 4, 'xiaohongshu', { ...pack, body: '更新后的简介' })
    expect(update.publications.find(item => item.platform === 'douyin')).toBe(active)
    expect(() => prepareCampaignPublication(campaign, 4, 'douyin', pack)).toThrow('publication dispatch must be reconciled')
    expect(() => attachCampaignAsset(campaign, 4, { assetId: 'other', kind: 'cover', label: 'Cover', provider: 'drive', sha256: 'a'.repeat(64) })).toThrow('publication dispatch must be reconciled')
  })

  it('locks published publications against overwriting their pack', () => {
    const campaign = createPreparedXiaohongshuCampaign()
    const published = {
      ...campaign.publications[0]!,
      publishedAt: '2026-08-05T02:00:00.000Z',
      publishedId: 'post-123',
      publishedUrl: 'https://www.xiaohongshu.com/explore/post-123',
      status: 'published' as const,
    }
    const lockedCampaign = { ...campaign, publications: [published] }
    expect(() => prepareCampaignPublication(lockedCampaign, 4, 'xiaohongshu', {
      ...published.pack!,
      body: '企图覆盖已发布内容',
    })).toThrow('已发布的平台记录已锁定')
  })

  it('rejects Xiaohongshu packs containing external URLs, bare domains, or off-platform CTAs', () => {
    const campaign = createPreparedXiaohongshuCampaign()
    const pack = campaign.publications[0]!.pack!
    expect(() => prepareCampaignPublication(campaign, 4, 'xiaohongshu', {
      ...pack,
      body: '完整版去官网 dao.yunle.fun 下载',
    })).toThrow('violates anti-diversion rules')
  })

  it('prepares an immutable pack from attached assets', () => {
    const update = prepareCampaignPublication(createCampaign(), 3, 'x', {
      artifactRef: 'drive://ak-ui/x-pack.json',
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back after six years.',
      summary: 'X launch post',
      tags: ['opensource', 'css'],
      title: 'ak-ui is back',
    }, new Date('2026-08-05T01:00:00.000Z'))

    expect(update.publications[0]).toMatchObject({
      pack: {
        contentHash: expect.stringMatching(/^[a-f\d]{64}$/),
        preparedAt: '2026-08-05T01:00:00.000Z',
        sourceRevision: 3,
      },
      status: 'ready',
    })
  })

  it('allows independent queue changes while preserving an unresolved submission', () => {
    const active = {
      platform: 'douyin' as const,
      status: 'publishing' as const,
      dispatch: {
        adapter: 'douyin-browser' as const,
        attemptId: 'codex-existing',
        archiveId: 'archive-approved',
        assetHashes: {},
        packHash: 'a'.repeat(64),
        sourceRevision: 3,
        startedAt: '2026-08-05T00:00:00.000Z',
        startedBy: 'owner',
        state: 'unknown' as const,
        errorCode: 'douyin_moderation_pending',
      },
    }
    const campaign = { ...createCampaign(), publications: [active], targetPlatforms: ['douyin' as const] }
    const update = updateCampaignDistribution(campaign, 3, [{ id: 'video', label: '视频首发', platforms: ['douyin', 'xiaohongshu'] }])
    expect(update.publications.find(item => item.platform === 'douyin')).toBe(active)
    expect(update.publicationQueue[0]!.platforms).toEqual(['douyin', 'xiaohongshu'])
    expect(() => updateCampaignDistribution(campaign, 3, [{ id: 'video', label: '视频首发', platforms: ['xiaohongshu'] }])).toThrow('提交中的平台必须保留')
  })

  it('starts another platform in the same wave while preserving an unresolved submission', () => {
    const active = {
      platform: 'douyin' as const,
      status: 'publishing' as const,
      dispatch: {
        adapter: 'douyin-browser' as const,
        attemptId: 'codex-existing',
        archiveId: 'archive-approved',
        assetHashes: {},
        packHash: 'a'.repeat(64),
        sourceRevision: 3,
        startedAt: '2026-08-05T00:00:00.000Z',
        startedBy: 'owner',
        state: 'unknown' as const,
      },
    }
    const campaign = createPreparedXiaohongshuCampaign()
    campaign.publicationQueue = [{ id: 'video', label: '视频首发', platforms: ['douyin', 'xiaohongshu'] }]
    campaign.publications.push(active)
    const update = beginCampaignPublicationDispatch(campaign, campaign.revision, 'xiaohongshu', 'owner', { attemptId: 'codex-xhs' })
    expect(update.publications.find(item => item.platform === 'douyin')).toBe(active)
    expect(update.publications.find(item => item.platform === 'xiaohongshu')).toMatchObject({
      status: 'publishing',
      dispatch: { attemptId: 'codex-xhs' },
    })
  })

  it('extends an existing queue while preserving prepared packs and adding planned targets', () => {
    const campaign = {
      ...createCampaign(),
      publicationQueue: [{ id: 'wave-1', label: 'X', platforms: ['x' as const] }],
    }
    const prepared = prepareCampaignPublication(campaign, 3, 'x', {
      assetIds: [],
      body: 'ak-ui is back.',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    })
    const update = updateCampaignDistribution({ ...campaign, publications: prepared.publications }, 3, [
      { id: 'wave-1', label: 'X', platforms: ['x'] },
      { id: 'wave-2', label: 'Bilibili', platforms: ['bilibili'] },
      { id: 'wave-3', label: 'Relationship feeds', platforms: ['qzone', 'wechat_moments'] },
    ])

    expect(update.targetPlatforms).toEqual(['x', 'bilibili', 'qzone', 'wechat_moments'])
    expect(update.publications).toEqual([
      expect.objectContaining({ pack: expect.any(Object), platform: 'x', status: 'ready' }),
      { platform: 'bilibili', status: 'planned' },
      { platform: 'qzone', status: 'planned' },
      { platform: 'wechat_moments', status: 'planned' },
    ])
  })

  it('prepares a Bilibili dynamic with ordered integrity-pinned images', () => {
    const update = prepareCampaignPublication(createBilibiliDynamicCampaign(), 3, 'bilibili', {
      assetIds: ['drive-slide-2', 'drive-slide-1'],
      body: '七年前咕掉的 ak-ui，被 AI 重新启动了。',
      format: 'dynamic',
      summary: '四图动态首发',
      tags: ['AI编程', '开源项目'],
      title: '七年前咕掉的 ak-ui，被 AI 重新启动了',
    })

    expect(update.publications[0]).toMatchObject({
      pack: {
        assetIds: ['drive-slide-2', 'drive-slide-1'],
        format: 'dynamic',
      },
      status: 'ready',
    })
  })

  it('rejects missing formats and video assets in a Bilibili dynamic', () => {
    const campaign = createBilibiliDynamicCampaign()
    const input = {
      assetIds: ['drive-slide-1'],
      body: 'Bilibili dynamic',
      summary: 'Review the dynamic',
      tags: ['opensource'],
      title: 'ak-ui is back',
    }

    expect(() => prepareCampaignPublication(campaign, 3, 'bilibili', input))
      .toThrow('must choose dynamic or video format')
    expect(() => prepareCampaignPublication(campaign, 3, 'bilibili', {
      ...input,
      assetIds: ['drive-demo-video'],
      format: 'dynamic',
    })).toThrow('does not support video asset')
  })

  it.each(['qzone', 'wechat_moments'] as const)('prepares an ordered image dynamic for %s', (platform) => {
    const campaign = createSocialDynamicCampaign(platform)
    const update = prepareCampaignPublication(campaign, 3, platform, {
      assetIds: ['drive-slide-2', 'drive-slide-1'],
      body: '七年前做了一半的 ak-ui，最近用 AI 重新启动了。',
      format: 'dynamic',
      summary: '个人关系链动态，复用已核验横版图片',
      tags: [],
      title: 'ak-ui 回来了',
    })

    expect(update.publications[0]).toMatchObject({
      pack: {
        assetIds: ['drive-slide-2', 'drive-slide-1'],
        format: 'dynamic',
      },
      status: 'ready',
    })
    expect(() => prepareCampaignPublication(campaign, 3, platform, {
      assetIds: ['drive-demo-video'],
      body: 'ak-ui is back',
      format: 'dynamic',
      summary: 'Reject a video in an image dynamic',
      tags: [],
      title: 'ak-ui is back',
    })).toThrow('does not support video asset')
  })

  it('imports a generated voiceover without persisting provider media URLs', () => {
    const campaign = createCampaign()
    const receipt: VoiceoverGenerationReceipt = {
      schemaVersion: 1,
      kind: 'voiceover-generation',
      audio: {
        assetId: 'drive-ak-ui-voiceover',
        kind: 'audio',
        label: 'AK UI voiceover',
        provider: 'drive',
        sha256: 'D'.repeat(64),
      },
      campaignId: campaign.id,
      durationMs: 4200,
      provider: {
        id: 'minimax',
        model: 'speech-2.8-hd',
        receipt: `minimax:sha256:${'e'.repeat(64)}`,
        speed: 1.04,
        voiceId: 'presenter-female',
        voiceKind: 'preset',
      },
      sourceRevision: campaign.revision,
      timing: {
        granularity: 'segment',
        words: [{ endMs: 4200, startMs: 0, text: '这是第一段旁白' }],
      },
      warnings: [],
    }

    const update = importCampaignVoiceover(campaign, campaign.revision, receipt)

    expect(update.assets.at(-1)).toEqual({
      ...receipt.audio,
      sha256: 'd'.repeat(64),
    })
    expect(update.nextAction).toContain('试听正式旁白')
  })

  it('rejects cloned voiceover metadata without an authorization receipt', () => {
    const campaign = createCampaign()
    expect(() => importCampaignVoiceover(campaign, campaign.revision, {
      schemaVersion: 1,
      kind: 'voiceover-generation',
      audio: {
        assetId: 'drive-cloned-voiceover',
        kind: 'audio',
        label: 'Cloned voiceover',
        provider: 'drive',
        sha256: 'e'.repeat(64),
      },
      campaignId: campaign.id,
      durationMs: 1000,
      provider: {
        id: 'elevenlabs',
        model: 'eleven_multilingual_v2',
        receipt: 'elevenlabs:request-1',
        speed: 1,
        voiceId: 'cloned-voice',
        voiceKind: 'cloned',
      },
      sourceRevision: campaign.revision,
      timing: {
        granularity: 'word',
        words: [{ endMs: 1000, startMs: 0, text: '测试' }],
      },
      warnings: [],
    })).toThrow('Cloned voiceover must include a consent receipt')
  })

  it('imports an immutable processed recording take and selects it for editing', () => {
    const campaign = { ...createCampaign(), stage: 'prepared' as const }
    const receipt: RecordingTakeReceipt = {
      schemaVersion: 1,
      kind: 'recording-take',
      campaignId: campaign.id,
      durationMs: 70744,
      operations: ['denoise', 'normalize', 'transcribe'],
      original: {
        assetId: 'drive-ak-ui-narration-raw',
        kind: 'audio',
        label: 'AK UI narration raw take',
        provider: 'drive',
        sha256: 'B'.repeat(64),
      },
      processed: {
        assetId: 'drive-ak-ui-narration-clean',
        kind: 'audio',
        label: 'AK UI narration clean take',
        provider: 'drive',
        sha256: 'C'.repeat(64),
      },
      processor: {
        id: 'media-use',
        receipt: `media-use:sha256:${'d'.repeat(64)}`,
        version: '1.0.0',
      },
      quality: {
        channels: 1,
        integratedLufs: -16,
        sampleRateHz: 48000,
        truePeakDbtp: -1.5,
      },
      role: 'narration',
      sourceRevision: campaign.revision,
      status: 'ready',
      takeId: 'narration-take-01',
      transcriptRef: 'drive://ak-ui/narration-take-01.transcript.json',
      warnings: [],
    }

    const imported = importCampaignRecordingTake(campaign, campaign.revision, receipt, new Date('2026-08-11T03:00:00.000Z'))

    expect(imported.assets).toEqual(expect.arrayContaining([
      expect.objectContaining({ assetId: receipt.original.assetId, sha256: 'b'.repeat(64) }),
      expect.objectContaining({ assetId: receipt.processed?.assetId, sha256: 'c'.repeat(64) }),
    ]))
    expect(imported.recording.takes).toContainEqual(expect.objectContaining({
      id: 'narration-take-01',
      importedAt: '2026-08-11T03:00:00.000Z',
      processedAssetId: 'drive-ak-ui-narration-clean',
      status: 'ready',
    }))

    const selected = setCampaignRecordingTakeSelection({
      ...campaign,
      ...imported,
      revision: campaign.revision + 1,
    }, campaign.revision + 1, receipt.takeId, true)

    expect(selected.recording.selectedByRole).toEqual({ narration: receipt.takeId })
    expect(selected.stage).toBe('recorded')
    expect(selected.nextAction).toContain('真人旁白')
  })

  it('does not allow an unprocessed take to become the active edit input', () => {
    const campaign: Campaign = {
      ...createCampaign(),
      recording: {
        selectedByRole: {},
        takes: [{
          durationMs: 10000,
          id: 'raw-take',
          importedAt: '2026-08-11T03:00:00.000Z',
          operations: [],
          originalAssetId: 'drive-raw-take',
          quality: {},
          role: 'narration',
          status: 'captured',
          warnings: [],
        }],
      },
    }

    expect(() => setCampaignRecordingTakeSelection(campaign, campaign.revision, 'raw-take', true))
      .toThrow('Only a technically ready recording take can be selected')
  })

  it('creates an expiring approval bound to the next campaign revision', () => {
    const prepared = prepareCampaignPublication(createCampaign(), 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back after six years.',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    })
    const campaign = { ...createCampaign(), publications: prepared.publications, revision: 4 }
    const update = approveCampaignPublications(campaign, 4, ['x'], 'yunyoujun', {
      now: new Date('2026-08-05T01:00:00.000Z'),
      ttlMs: 15 * 60 * 1000,
    })

    expect(update.publications[0]).toMatchObject({
      approval: {
        assetHashes: { 'drive-ak-ui-video': 'a'.repeat(64) },
        approvedBy: 'yunyoujun',
        campaignRevision: 5,
        expiresAt: '2026-08-05T01:15:00.000Z',
      },
      status: 'approved',
    })
  })

  it('starts and reconciles a Bilibili browser attempt without treating upload as publication', () => {
    const base: Campaign = { ...createCampaign(), targetPlatforms: ['bilibili'], publications: [{ platform: 'bilibili', status: 'planned' }] }
    base.assets.push({ assetId: 'cover', kind: 'cover', label: 'Cover', provider: 'drive', sha256: 'b'.repeat(64) })
    const prepared = prepareCampaignPublication(base, 3, 'bilibili', {
      assetIds: ['drive-ak-ui-video', 'cover'],
      body: 'Description',
      format: 'video',
      summary: 'Full video',
      tags: ['UI'],
      title: 'Title',
    })
    const campaign = { ...base, publications: prepared.publications, revision: 4 }
    const started = beginCampaignPublicationDispatch(campaign, 4, 'bilibili', 'owner', { attemptId: 'bili-1' })
    expect(started.publications[0]).toMatchObject({ status: 'publishing', dispatch: { adapter: 'bilibili-browser', state: 'in_progress' } })
    const active = { ...campaign, ...started, revision: 5 }
    expect(() => beginCampaignPublicationDispatch(active, 5, 'bilibili', 'owner')).toThrow()
    expect(() => recordCampaignPublication(active, 5, 'bilibili', { publishedAt: '2026-09-10T00:00:00.000Z', url: 'https://member.bilibili.com/platform/home' }, new Date(), { archiveAuthorized: true })).toThrow('BV video URL')
    const recorded = recordCampaignPublication(active, 5, 'bilibili', { publishedAt: '2026-09-10T00:00:00.000Z', url: 'https://www.bilibili.com/video/BV1uemABCEwY?share=1' }, new Date(), { archiveAuthorized: true })
    expect(recorded.publications[0]).toMatchObject({ status: 'published', contentId: 'BV1uemABCEwY', url: 'https://www.bilibili.com/video/BV1uemABCEwY', dispatch: { state: 'succeeded' } })
  })

  it('starts the X dispatch after archive authorization without creating a legacy TTL approval', () => {
    const base = {
      ...createCampaign(),
      publicationQueue: [
        { id: 'wave-1', label: 'X', platforms: ['x' as const] },
        { id: 'wave-2', label: 'Bilibili', platforms: ['bilibili' as const] },
      ],
      publications: [
        { platform: 'x' as const, status: 'planned' as const },
        { platform: 'bilibili' as const, status: 'ready' as const },
      ],
      targetPlatforms: ['x' as const, 'bilibili' as const],
    }
    const prepared = prepareCampaignPublication(base, 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back with an installable Agent Skill.',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    })
    const campaign = { ...base, publications: prepared.publications, revision: 4 }
    const started = beginCampaignPublicationDispatch(campaign, 4, 'x', 'yunyoujun', {
      attemptId: 'dispatch-x-1',
      now: new Date('2026-08-16T12:00:00.000Z'),
    })

    expect(started.publications[0]).toMatchObject({
      dispatch: {
        attemptId: 'dispatch-x-1',
        packHash: prepared.publications[0]?.pack?.contentHash,
        state: 'in_progress',
      },
      status: 'publishing',
    })
    expect(started.publications[0]).not.toHaveProperty('approval')
    expect(started.nextAction).toContain('结果写回前禁止')
  })

  it('unlocks Bilibili only after X returns a post URL and receipt data', () => {
    const base = {
      ...createCampaign(),
      publicationQueue: [
        { id: 'wave-1', label: 'X', platforms: ['x' as const] },
        { id: 'wave-2', label: 'Bilibili', platforms: ['bilibili' as const] },
      ],
      publications: [
        { platform: 'x' as const, status: 'planned' as const },
        { platform: 'bilibili' as const, status: 'ready' as const },
      ],
      targetPlatforms: ['x' as const, 'bilibili' as const],
    }
    const prepared = prepareCampaignPublication(base, 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back with an installable Agent Skill.',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    })
    const campaign = { ...base, publications: prepared.publications, revision: 4 }
    const started = beginCampaignPublicationDispatch(campaign, 4, 'x', 'yunyoujun', {
      attemptId: 'dispatch-x-1',
      now: new Date('2026-08-16T12:00:00.000Z'),
    })
    const dispatching = { ...campaign, publications: started.publications, revision: 5 }
    const finished = finishCampaignPublicationDispatch(dispatching, 5, 'x', 'dispatch-x-1', {
      contentId: '1957000000000000000',
      outcome: 'published',
      publishedAt: '2026-08-16T12:00:10.000Z',
      url: 'https://x.com/i/web/status/1957000000000000000',
    }, new Date('2026-08-16T12:00:10.000Z'))

    expect(finished.publications[0]).toMatchObject({
      contentId: '1957000000000000000',
      dispatch: { state: 'succeeded' },
      status: 'published',
      url: 'https://x.com/i/web/status/1957000000000000000',
    })
    expect(finished.nextAction).toContain('哔哩哔哩')
  })

  it('stops at X on a known failure and forbids automatic retry on an unknown result', () => {
    const prepared = prepareCampaignPublication(createCampaign(), 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'ak-ui is back with an installable Agent Skill.',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    })
    const campaign = { ...createCampaign(), publications: prepared.publications, revision: 4 }
    const started = beginCampaignPublicationDispatch(campaign, 4, 'x', 'yunyoujun', {
      attemptId: 'dispatch-x-1',
    })
    const dispatching = { ...campaign, publications: started.publications, revision: 5 }

    const failed = finishCampaignPublicationDispatch(dispatching, 5, 'x', 'dispatch-x-1', {
      errorCode: 'POST_REJECTED',
      errorMessage: 'X rejected the post',
      outcome: 'failed',
    })
    expect(failed.publications[0]).toMatchObject({ dispatch: { state: 'failed' }, status: 'failed' })
    expect(failed.nextAction).toContain('后续波次保持锁定')

    const unknown = finishCampaignPublicationDispatch(dispatching, 5, 'x', 'dispatch-x-1', {
      errorCode: 'POST_RESULT_UNKNOWN',
      errorMessage: 'No definitive response',
      outcome: 'unknown',
    })
    expect(unknown.publications[0]).toMatchObject({ dispatch: { state: 'unknown' }, status: 'publishing' })
    expect(unknown.nextAction).toContain('禁止自动重试')
  })

  it('blocks approval for a later wave until the preceding wave is published', () => {
    const campaign: Campaign = {
      ...createCampaign(),
      publicationQueue: [
        { id: 'wave-1', label: 'Short launch', platforms: ['x'] },
        { id: 'wave-2', label: 'Editorial', platforms: ['wechat_official'] },
      ],
      publications: [
        { platform: 'x', status: 'ready' },
        { platform: 'wechat_official', status: 'planned' },
      ],
      targetPlatforms: ['x', 'wechat_official'],
    }
    const prepared = prepareCampaignPublication(campaign, 3, 'wechat_official', {
      assetIds: [],
      body: 'A seven-year project revival story.',
      summary: 'WeChat article draft',
      tags: ['opensource'],
      title: 'Reviving an old project with AI',
    })
    const readyCampaign = { ...campaign, publications: prepared.publications, revision: 4 }

    expect(() => approveCampaignPublications(readyCampaign, 4, ['wechat_official'], 'yunyoujun'))
      .toThrow('微信公众号 尚未启动：请先完成 X 的发布')

    const unlockedCampaign = {
      ...readyCampaign,
      publications: readyCampaign.publications.map(publication => (
        publication.platform === 'x' ? { ...publication, status: 'published' as const } : publication
      )),
    }
    expect(approveCampaignPublications(unlockedCampaign, 4, ['wechat_official'], 'yunyoujun').publications[1])
      .toMatchObject({ platform: 'wechat_official', status: 'approved' })
  })

  it('rejects assets that are not integrity-pinned', () => {
    const campaign = createCampaign()

    expect(() => attachCampaignAsset(campaign, 3, {
      assetId: 'drive-cover',
      kind: 'cover',
      label: 'Cover',
      provider: 'drive',
    })).toThrow('Asset SHA-256 is required')
  })

  it('rejects an incomplete Xiaohongshu pack before it becomes ready', () => {
    const campaign = {
      ...createCampaign(),
      publications: [{ platform: 'xiaohongshu' as const, status: 'planned' as const }],
      targetPlatforms: ['xiaohongshu' as const],
    }

    expect(() => prepareCampaignPublication(campaign, 3, 'xiaohongshu', {
      assetIds: [],
      body: 'Incomplete note body',
      summary: 'Incomplete pack',
      tags: [],
      title: 'Incomplete note',
    })).toThrow('小红书 publication pack is missing or invalid: format, coverText, ctaText, tags, assetIds')
  })

  it('records an approved Xiaohongshu publication and advances the campaign', () => {
    const prepared = createPreparedXiaohongshuCampaign()
    const approved = approveCampaignPublications(prepared, 4, ['xiaohongshu'], 'yunyoujun', {
      now: new Date('2026-08-05T01:00:00.000Z'),
    })
    const campaign = { ...prepared, publications: approved.publications, revision: 5 }

    const update = recordCampaignPublication(campaign, 5, 'xiaohongshu', {
      contentId: 'note-123',
      publishedAt: '2026-08-05T01:10:00.000Z',
      url: 'https://www.xiaohongshu.com/explore/note-123',
    }, new Date('2026-08-05T01:10:00.000Z'))

    expect(update).toMatchObject({
      nextAction: '安排 24 小时首轮反馈采集',
      publications: [{
        contentId: 'note-123',
        platform: 'xiaohongshu',
        status: 'published',
        url: 'https://www.xiaohongshu.com/explore/note-123',
      }],
      stage: 'published',
    })
  })

  it('rejects publication recording without a current approval', () => {
    const campaign = createPreparedXiaohongshuCampaign()

    expect(() => recordCampaignPublication(campaign, 4, 'xiaohongshu', {
      publishedAt: '2026-08-05T01:10:00.000Z',
      url: 'https://www.xiaohongshu.com/explore/note-123',
    }, new Date('2026-08-05T01:10:00.000Z'))).toThrow('Publication approval is not valid: approval_missing')
  })

  it('rejects publication recording after approval expires or the campaign changes', () => {
    const prepared = createPreparedXiaohongshuCampaign()
    const approved = approveCampaignPublications(prepared, 4, ['xiaohongshu'], 'yunyoujun', {
      now: new Date('2026-08-05T01:00:00.000Z'),
      ttlMs: 15 * 60 * 1000,
    })
    const campaign = { ...prepared, publications: approved.publications, revision: 5 }
    const receipt = {
      publishedAt: '2026-08-05T01:20:00.000Z',
      url: 'https://www.xiaohongshu.com/explore/note-123',
    }

    expect(() => recordCampaignPublication(campaign, 5, 'xiaohongshu', receipt, new Date('2026-08-05T01:20:00.000Z')))
      .toThrow('Publication approval is not valid: approval_expired')
    expect(() => recordCampaignPublication({ ...campaign, revision: 6 }, 6, 'xiaohongshu', receipt, new Date('2026-08-05T01:10:00.000Z')))
      .toThrow('Publication approval is not valid: campaign_changed')
  })

  it('invalidates older approvals when a new approval changes the campaign revision', () => {
    const campaign = createCampaign()
    const xPack = prepareCampaignPublication(campaign, 3, 'x', {
      assetIds: ['drive-ak-ui-video'],
      body: 'X launch post',
      summary: 'X launch post',
      tags: ['opensource'],
      title: 'ak-ui is back',
    }).publications[0]?.pack
    const bilibiliPack = {
      ...xPack!,
      contentHash: 'b'.repeat(64),
      summary: 'Bilibili launch post',
      title: 'ak-ui 六年后回归',
    }
    const firstApproval = approveCampaignPublications({
      ...campaign,
      publications: [
        { pack: xPack, platform: 'x', status: 'ready' },
        { pack: bilibiliPack, platform: 'bilibili', status: 'ready' },
      ],
      revision: 4,
      targetPlatforms: ['x', 'bilibili'],
    }, 4, ['x'], 'yunyoujun')

    const secondApproval = approveCampaignPublications({
      ...campaign,
      publications: firstApproval.publications,
      revision: 5,
      targetPlatforms: ['x', 'bilibili'],
    }, 5, ['bilibili'], 'yunyoujun')

    expect(secondApproval.publications[0]).toMatchObject({ platform: 'x', status: 'ready' })
    expect(secondApproval.publications[0]).not.toHaveProperty('approval')
    expect(secondApproval.publications[1]).toMatchObject({
      approval: { campaignRevision: 6 },
      platform: 'bilibili',
      status: 'approved',
    })
  })

  it('imports generated platform covers through one versioned receipt', () => {
    const campaign = createCampaign()
    const prepared = prepareCampaignPublication({
      ...campaign,
      publications: [
        { platform: 'bilibili', status: 'planned' },
        { platform: 'douyin', status: 'planned' },
      ],
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, 'bilibili', {
      assetIds: ['drive-ak-ui-video'],
      body: 'Bilibili launch post',
      coverText: '一次生成四个平台封面',
      format: 'video',
      summary: 'Bilibili launch post',
      tags: ['opensource'],
      title: 'Studio 多平台封面',
    }, new Date('2026-08-05T01:00:00.000Z'))
    const preparedAll = prepareCampaignPublication({
      ...campaign,
      publications: prepared.publications,
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, 'douyin', {
      assetIds: ['drive-ak-ui-video'],
      body: 'Douyin launch post',
      coverText: '一套素材适配多平台',
      summary: 'Douyin launch post',
      tags: ['opensource'],
      title: 'Studio 多平台封面',
    }, new Date('2026-08-05T01:00:00.000Z'))
    const receipt: CampaignCoverReceipt = {
      schemaVersion: 1,
      kind: 'campaign-cover-generation',
      campaignId: campaign.id,
      sourceRevision: 3,
      generator: {
        id: 'everything-generator/cover-generator',
        version: 'cover-document-v2',
      },
      projectRef: 'https://drive.yunle.fun/covers/ak-ui/cover.json',
      manifestRef: 'https://drive.yunle.fun/covers/ak-ui/manifest.json',
      outputs: [
        {
          platform: 'bilibili',
          asset: {
            assetId: 'drive-ak-ui-cover-bilibili',
            kind: 'cover',
            label: 'Bilibili cover',
            provider: 'drive',
            sha256: 'b'.repeat(64),
          },
          auditRef: 'https://drive.yunle.fun/covers/ak-ui/bilibili-audit.md',
          height: 717,
          templateId: 'bilibili-focus-v1',
          width: 1146,
        },
        {
          platform: 'douyin',
          asset: {
            assetId: 'drive-ak-ui-cover-douyin',
            kind: 'cover',
            label: 'Douyin cover',
            provider: 'drive',
            sha256: 'c'.repeat(64),
          },
          auditRef: 'https://drive.yunle.fun/covers/ak-ui/douyin-audit.md',
          height: 1440,
          templateId: 'douyin-focus-v1',
          width: 1080,
        },
      ],
      warnings: [],
    }

    const update = importCampaignCovers({
      ...campaign,
      publications: preparedAll.publications,
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, receipt, new Date('2026-08-05T02:00:00.000Z'))

    expect(update.assets.map(asset => asset.assetId)).toEqual([
      'drive-ak-ui-video',
      'drive-ak-ui-cover-bilibili',
      'drive-ak-ui-cover-douyin',
    ])
    expect(update.publications).toEqual(expect.arrayContaining([
      expect.objectContaining({
        platform: 'bilibili',
        status: 'ready',
        pack: expect.objectContaining({
          artifactRef: receipt.manifestRef,
          assetIds: ['drive-ak-ui-video', 'drive-ak-ui-cover-bilibili'],
          coverProjectRef: receipt.projectRef,
          preparedAt: '2026-08-05T02:00:00.000Z',
        }),
      }),
      expect.objectContaining({
        platform: 'douyin',
        status: 'ready',
        pack: expect.objectContaining({
          assetIds: ['drive-ak-ui-video', 'drive-ak-ui-cover-douyin'],
          coverProjectRef: receipt.projectRef,
        }),
      }),
    ]))
    expect(update.nextAction).toContain('人工批准')

    const replacement: CampaignCoverReceipt = {
      ...receipt,
      outputs: [{ ...receipt.outputs[0]!, asset: { ...receipt.outputs[0]!.asset, assetId: 'drive-ak-ui-cover-bilibili-v2', sha256: 'd'.repeat(64) } }],
    }
    const regenerated = importCampaignCovers({
      ...campaign,
      ...update,
      targetPlatforms: ['bilibili', 'douyin'],
    }, 3, replacement)
    expect(regenerated.publications.find(publication => publication.platform === 'bilibili')?.pack?.assetIds)
      .toEqual(['drive-ak-ui-video', 'drive-ak-ui-cover-bilibili-v2'])
    expect(regenerated.publications.find(publication => publication.platform === 'douyin')?.pack?.assetIds)
      .toEqual(['drive-ak-ui-video', 'drive-ak-ui-cover-douyin'])
    expect(regenerated.assets.map(asset => asset.assetId)).toContain('drive-ak-ui-cover-bilibili')
    expect(regenerated.publications.find(publication => publication.platform === 'bilibili')?.pack?.contentHash)
      .not
      .toBe(update.publications.find(publication => publication.platform === 'bilibili')?.pack?.contentHash)
  })
})
