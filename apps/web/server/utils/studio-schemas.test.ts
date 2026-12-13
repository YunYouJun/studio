import { describe, expect, it } from 'vitest'
import {
  campaignSchema,
  contentSeriesSchema,
  createCampaignSchema,
  createPlanningCampaignSchema,
  importCampaignCoversSchema,
  importRecordingTakeSchema,
  importVoiceoverGenerationSchema,
  mutateCampaignPlanningSchema,
  parseCampaignView,
  platformSchema,
  publicationPackSchema,
  recordingTakeSchema,
  skillReceiptSchema,
  updateCampaignDistributionSchema,
} from './studio-schemas'

it('reads historical schedules without treating them as writable publications or approvals', () => {
  const date = '2026-12-01T00:00:00Z'
  const scheduled = { platform: 'bilibili', scheduledAt: date, status: 'scheduled' }
  const channel = { ...scheduled, platform: 'wechat-channels' }
  const input = {
    id: 'studio',
    revision: 1,
    title: 'Studio',
    summary: 'Review',
    projectUrl: 'https://example.com',
    createdAt: date,
    updatedAt: date,
    targetPlatforms: ['bilibili'],
    stage: 'recorded',
    assets: [],
    nextAction: 'Review',
    publications: [scheduled, channel],
  }
  const view = parseCampaignView(input)
  expect(view.publications).toEqual([scheduled])
  expect(view.channelSchedule).toEqual(channel)
  expect(input.publications).toHaveLength(2)
  expect(campaignSchema.safeParse(input).success).toBe(false)
  expect(campaignSchema.safeParse(view).success).toBe(false)
  expect(() => parseCampaignView({ ...input, publications: [{ ...scheduled, platform: 'unrecognized' }] })).toThrow()
})

const validInput = {
  expectedRevision: 3,
  receipt: {
    schemaVersion: 1,
    kind: 'campaign-cover-generation',
    campaignId: 'studio-launch',
    sourceRevision: 3,
    generator: {
      id: 'everything-generator/cover-generator',
      version: 'cover-document-v2',
    },
    projectRef: 'https://drive.yunle.fun/covers/studio/cover.json',
    manifestRef: 'https://drive.yunle.fun/covers/studio/manifest.json',
    outputs: [{
      platform: 'bilibili',
      asset: {
        assetId: 'drive-studio-cover-bilibili',
        kind: 'cover',
        label: 'Bilibili cover',
        provider: 'drive',
        sha256: 'a'.repeat(64),
      },
      auditRef: 'https://drive.yunle.fun/covers/studio/bilibili-audit.md',
      height: 717,
      templateId: 'bilibili-focus-v1',
      width: 1146,
    }],
    warnings: [],
  },
}

describe('campaign cover receipt schema', () => {
  it('accepts lightweight candidate input and enforces the draft activation gate', () => {
    expect(createPlanningCampaignSchema.safeParse({
      kind: 'candidate',
      project: {
        canonicalUrl: 'https://github.com/YunYouJun/studio',
        title: 'Studio',
      },
      promotionReason: 'The queue now supports explicit planning',
      title: 'Introduce campaign planning',
    }).success).toBe(true)

    const candidate = {
      assets: [],
      createdAt: '2026-08-15T00:00:00.000Z',
      id: 'studio-planning',
      nextAction: '',
      projectId: 'studio-project',
      projectUrl: 'https://github.com/YunYouJun/studio',
      promotionReason: 'The queue now supports explicit planning',
      publications: [],
      revision: 1,
      stage: 'candidate',
      summary: '',
      targetPlatforms: [],
      title: 'Introduce campaign planning',
      updatedAt: '2026-08-15T00:00:00.000Z',
    }
    expect(campaignSchema.safeParse(candidate).success).toBe(true)
    expect(campaignSchema.safeParse({ ...candidate, stage: 'draft' }).success).toBe(false)
  })

  it('validates explicit queue and start mutations', () => {
    expect(mutateCampaignPlanningSchema.safeParse({
      action: 'enqueue',
      expectedRevision: 1,
    }).success).toBe(true)
    expect(mutateCampaignPlanningSchema.safeParse({
      action: 'start',
      expectedRevision: 2,
      nextAction: 'Verify the one-minute demo path',
      summary: 'A verified creator operations planning workflow.',
      targetPlatforms: ['bilibili'],
    }).success).toBe(true)
    expect(mutateCampaignPlanningSchema.safeParse({
      action: 'start',
      expectedRevision: 2,
      nextAction: '',
      summary: '',
      targetPlatforms: [],
    }).success).toBe(false)
  })

  it('validates relationship-feed distribution waves without duplicate platforms', () => {
    const input = {
      expectedRevision: 3,
      publicationQueue: [
        { id: 'wave-1', label: 'X', platforms: ['x'] },
        { id: 'wave-2', label: 'Bilibili', platforms: ['bilibili'] },
        { id: 'wave-3', label: 'Relationship feeds', platforms: ['qzone', 'wechat_moments'] },
      ],
    }
    expect(updateCampaignDistributionSchema.safeParse(input).success).toBe(true)
    expect(updateCampaignDistributionSchema.safeParse({
      ...input,
      publicationQueue: [...input.publicationQueue, { id: 'wave-4', label: 'Duplicate', platforms: ['qzone'] }],
    }).success).toBe(false)
  })

  it('accepts visual and relationship feeds as campaign publication targets', () => {
    expect(platformSchema.parse('xiaohongshu')).toBe('xiaohongshu')
    expect(platformSchema.parse('qzone')).toBe('qzone')
    expect(platformSchema.parse('wechat_moments')).toBe('wechat_moments')
    expect(platformSchema.parse('wechat_official')).toBe('wechat_official')
    expect(createCampaignSchema.safeParse({
      nextAction: 'Prepare the Xiaohongshu note pack',
      projectUrl: 'https://github.com/YunYouJun/studio',
      summary: 'A creator operations workbench.',
      targetPlatforms: ['xiaohongshu'],
      title: 'Studio launch',
    }).success).toBe(true)
  })

  it('accepts the seeded content series and campaign association input', () => {
    expect(contentSeriesSchema.parse({
      createdAt: '2026-08-10T00:00:00+08:00',
      defaultPlatforms: ['bilibili', 'douyin'],
      id: 'xiaoyun-dream-workshop',
      nextAction: 'Choose the first episode',
      revision: 1,
      status: 'active',
      summary: 'A recurring series for playful developer tools.',
      tagline: 'Turn strange ideas into playful websites',
      title: '小云梦工坊',
      updatedAt: '2026-08-10T00:00:00+08:00',
      voiceoverProfile: {
        defaultVoice: {
          label: '小云·俏皮萌妹',
          speed: 1,
          voiceId: 'qiaopi_mengmei',
          voiceKind: 'preset',
        },
        longFormVoice: {
          label: '小云·甜美女性',
          speed: 1,
          voiceId: 'female-tianmei',
          voiceKind: 'preset',
        },
        model: 'speech-2.8-hd',
        provider: 'minimax',
      },
    })).toMatchObject({
      id: 'xiaoyun-dream-workshop',
      voiceoverProfile: {
        defaultVoice: { voiceId: 'qiaopi_mengmei' },
        longFormVoice: { voiceId: 'female-tianmei' },
      },
    })

    expect(createCampaignSchema.parse({
      nextAction: 'Record the first episode',
      publishSequentially: true,
      projectUrl: 'https://github.com/YunYouJun/studio',
      seriesId: 'xiaoyun-dream-workshop',
      sourceCampaignId: 'studio-launch-source',
      summary: 'Introduce Studio as a creator operations workbench.',
      targetPlatforms: ['bilibili', 'douyin'],
      title: 'Studio launch',
    })).toMatchObject({
      publishSequentially: true,
      seriesId: 'xiaoyun-dream-workshop',
      sourceCampaignId: 'studio-launch-source',
    })
  })

  it('accepts the versioned generator receipt', () => {
    expect(importCampaignCoversSchema.parse(validInput)).toEqual(validInput)
  })

  it('persists Xiaohongshu format and interaction CTA in publication packs', () => {
    expect(publicationPackSchema.parse({
      assetIds: ['drive-cover-first'],
      body: 'A complete note body.',
      contentHash: 'a'.repeat(64),
      coverText: 'First image copy',
      ctaText: 'Which workflow should I share next?',
      format: 'note',
      preparedAt: '2026-08-07T00:00:00.000Z',
      sourceRevision: 3,
      summary: 'Review the note pack',
      tags: ['creator-tools'],
      title: 'A searchable title',
    })).toMatchObject({ format: 'note' })
  })

  it('persists a Bilibili dynamic format with ordered media', () => {
    expect(publicationPackSchema.parse({
      assetIds: ['drive-slide-1', 'drive-slide-2'],
      body: 'A complete Bilibili dynamic.',
      contentHash: 'b'.repeat(64),
      format: 'dynamic',
      preparedAt: '2026-08-15T00:00:00.000Z',
      sourceRevision: 1,
      summary: 'Review the ordered dynamic assets',
      tags: ['AI编程'],
      title: 'ak-ui is back',
    })).toMatchObject({
      assetIds: ['drive-slide-1', 'drive-slide-2'],
      format: 'dynamic',
    })
  })

  it('persists a revision-pinned GitHub Markdown source', () => {
    expect(publicationPackSchema.parse({
      assetIds: [],
      body: '共用的博客与公众号正文。',
      contentHash: 'a'.repeat(64),
      preparedAt: '2026-08-17T00:00:00.000Z',
      source: {
        branch: 'valaxy',
        contentHash: 'b'.repeat(64),
        path: 'pages/_drafts/studio.md',
        provider: 'github',
        repository: 'YunYouJun/yunyoujun.github.io',
        revision: 'c'.repeat(40),
      },
      sourceRevision: 1,
      summary: '分享摘要',
      tags: ['Studio'],
      title: 'Studio 发布流',
    })).toMatchObject({
      source: {
        path: 'pages/_drafts/studio.md',
        revision: 'c'.repeat(40),
      },
    })
  })

  it.each(['qzone', 'wechat_moments'] as const)('rejects an incomplete ready %s dynamic pack', (platform) => {
    const campaign = {
      assets: [],
      createdAt: '2026-08-16T00:00:00.000Z',
      id: `${platform}-launch`,
      nextAction: 'Review the dynamic pack',
      projectUrl: 'https://github.com/YunYouJun/ak-ui',
      publications: [{
        pack: {
          assetIds: [],
          body: 'Incomplete dynamic',
          contentHash: 'a'.repeat(64),
          preparedAt: '2026-08-16T00:00:00.000Z',
          sourceRevision: 1,
          summary: 'Missing format and image',
          tags: [],
          title: 'ak-ui is back',
        },
        platform,
        status: 'ready',
      }],
      revision: 1,
      stage: 'draft',
      summary: 'A revived design reference and Agent Skill.',
      targetPlatforms: [platform],
      title: 'ak-ui revival',
      updatedAt: '2026-08-16T00:00:00.000Z',
    }

    expect(campaignSchema.safeParse(campaign).success).toBe(false)
  })

  it('rejects a durable Xiaohongshu publication with an incomplete ready pack', () => {
    expect(campaignSchema.safeParse({
      assets: [],
      createdAt: '2026-08-07T00:00:00.000Z',
      id: 'xiaohongshu-launch',
      nextAction: 'Review the note pack',
      projectUrl: 'https://github.com/YunYouJun/studio',
      publications: [{
        pack: {
          assetIds: [],
          body: 'Incomplete body',
          contentHash: 'a'.repeat(64),
          preparedAt: '2026-08-07T00:00:00.000Z',
          sourceRevision: 1,
          summary: 'Incomplete pack',
          tags: [],
          title: 'Incomplete title',
        },
        platform: 'xiaohongshu',
        status: 'ready',
      }],
      revision: 1,
      stage: 'draft',
      summary: 'A creator operations workbench.',
      targetPlatforms: ['xiaohongshu'],
      title: 'Studio launch',
      updatedAt: '2026-08-07T00:00:00.000Z',
    }).success).toBe(false)
  })

  it('persists an ordered publication queue and allows optional drafts after queued publications', () => {
    const campaign = {
      assets: [],
      createdAt: '2026-08-12T00:00:00.000Z',
      id: 'ak-ui-revival',
      nextAction: 'Publish X first',
      publicationQueue: [
        { id: 'wave-1', label: 'Short launch', platforms: ['x'] },
        { id: 'wave-2', label: 'Editorial', platforms: ['wechat_official', 'xiaohongshu'] },
        { id: 'wave-3', label: 'Video', platforms: ['douyin', 'bilibili'] },
      ],
      projectUrl: 'https://github.com/YunYouJun/ak-ui',
      publications: [
        { platform: 'x', status: 'ready' },
        { platform: 'wechat_official', status: 'planned' },
        { platform: 'xiaohongshu', status: 'planned' },
        { platform: 'douyin', status: 'planned' },
        { platform: 'bilibili', status: 'planned' },
        { platform: 'juejin', status: 'planned' },
      ],
      revision: 15,
      stage: 'draft',
      summary: 'A revived design reference and Agent Skill.',
      targetPlatforms: ['x', 'wechat_official', 'xiaohongshu', 'douyin', 'bilibili'],
      title: 'ak-ui revival',
      updatedAt: '2026-08-12T00:00:00.000Z',
    }

    expect(campaignSchema.safeParse(campaign).success).toBe(true)
    expect(campaignSchema.safeParse({
      ...campaign,
      targetPlatforms: ['x', 'xiaohongshu', 'wechat_official', 'douyin', 'bilibili'],
    }).success).toBe(false)
    expect(campaignSchema.safeParse({
      ...campaign,
      publications: [...campaign.publications, { platform: 'juejin', status: 'planned' }],
    }).success).toBe(false)
  })

  it('accepts complete skill receipt audit fields and requires retry guidance', () => {
    const receipt = {
      artifacts: [{ kind: 'copy', platform: 'xiaohongshu', ref: 'drive://pack/xiaohongshu.md' }],
      campaignId: 'xiaohongshu-launch',
      invocationId: 'invoke-1',
      outputs: [],
      requiresApproval: true,
      retryable: false,
      skillId: 'publish-content',
      status: 'requires_action',
      summary: 'Prepared a reviewable pack',
      warnings: [],
    }

    expect(skillReceiptSchema.parse(receipt)).toEqual(receipt)
    expect(skillReceiptSchema.safeParse({
      ...receipt,
      retryable: true,
      warnings: ['Source unavailable'],
    }).success).toBe(false)
  })

  it('rejects unknown versions and cover assets without integrity hashes', () => {
    expect(importCampaignCoversSchema.safeParse({
      ...validInput,
      receipt: { ...validInput.receipt, schemaVersion: 2 },
    }).success).toBe(false)
    expect(importCampaignCoversSchema.safeParse({
      ...validInput,
      receipt: {
        ...validInput.receipt,
        outputs: [{
          ...validInput.receipt.outputs[0],
          asset: { ...validInput.receipt.outputs[0].asset, sha256: undefined },
        }],
      },
    }).success).toBe(false)
  })
})

describe('recording take receipt schema', () => {
  const receipt = {
    schemaVersion: 1,
    kind: 'recording-take',
    campaignId: 'ak-ui-launch',
    durationMs: 70744,
    operations: ['denoise', 'normalize', 'transcribe'],
    original: {
      assetId: 'drive-ak-ui-narration-raw',
      kind: 'audio',
      label: 'AK UI narration raw',
      provider: 'drive',
      sha256: 'a'.repeat(64),
    },
    processed: {
      assetId: 'drive-ak-ui-narration-clean',
      kind: 'audio',
      label: 'AK UI narration clean',
      provider: 'drive',
      sha256: 'b'.repeat(64),
    },
    processor: {
      id: 'media-use',
      receipt: `media-use:sha256:${'c'.repeat(64)}`,
      version: '1.0.0',
    },
    quality: {
      channels: 1,
      integratedLufs: -16,
      sampleRateHz: 48000,
      truePeakDbtp: -1.5,
    },
    role: 'narration',
    sourceRevision: 3,
    status: 'ready',
    takeId: 'narration-take-01',
    transcriptRef: 'drive://ak-ui/narration-take-01.transcript.json',
    warnings: [],
  } as const

  const captureSource = {
    artifactRef: 'git://content/campaigns/ak-ui/script.md',
    contentHash: 'd'.repeat(64),
    recordedAt: '2026-10-07T01:00:00.000Z',
    recovered: true,
    segmentId: 'opening',
    segmentTitle: 'Opening',
    takeNumber: 2,
  }

  it('accepts original and derived Drive assets with processing provenance', () => {
    expect(importRecordingTakeSchema.safeParse({ expectedRevision: 3, receipt }).success).toBe(true)
  })

  it('retains capture provenance in both imported receipts and stored take records', () => {
    const input = importRecordingTakeSchema.parse({ expectedRevision: 3, receipt: { ...receipt, captureSource } })
    expect(input.receipt.captureSource).toEqual(captureSource)
    const take = recordingTakeSchema.parse({
      ...receipt,
      captureSource,
      id: receipt.takeId,
      importedAt: '2026-10-07T02:00:00.000Z',
      originalAssetId: receipt.original.assetId,
    })
    expect(take.captureSource).toEqual(captureSource)
    expect(take.sourceRevision).toBe(receipt.sourceRevision)
  })

  it.each([
    { artifactRef: '' },
    { artifactRef: 'a'.repeat(2049) },
    { contentHash: 'not-a-sha256' },
    { recordedAt: 'yesterday' },
    { segmentId: '' },
    { segmentId: 'a'.repeat(161) },
    { segmentTitle: '' },
    { segmentTitle: 'a'.repeat(241) },
    { takeNumber: 0 },
    { takeNumber: 1.5 },
    { takeNumber: 10001 },
    { recovered: 'yes' },
  ])('rejects invalid captured source metadata: %j', (patch) => {
    expect(importRecordingTakeSchema.safeParse({
      expectedRevision: 3,
      receipt: { ...receipt, captureSource: { ...captureSource, ...patch } },
    }).success).toBe(false)
  })

  it('rejects script capture metadata attached to a camera recording', () => {
    expect(importRecordingTakeSchema.safeParse({
      expectedRevision: 3,
      receipt: {
        ...receipt,
        captureSource,
        original: { ...receipt.original, kind: 'video' },
        processed: { ...receipt.processed, kind: 'video' },
        role: 'camera',
      },
    }).success).toBe(false)
  })

  it('rejects mutating operations without a derived asset or processor receipt', () => {
    expect(importRecordingTakeSchema.safeParse({
      expectedRevision: 3,
      receipt: { ...receipt, processed: undefined, processor: undefined },
    }).success).toBe(false)
  })

  it('rejects a ready take without a technical processor receipt', () => {
    expect(importRecordingTakeSchema.safeParse({
      expectedRevision: 3,
      receipt: {
        ...receipt,
        operations: [],
        processed: undefined,
        processor: undefined,
      },
    }).success).toBe(false)
  })

  it('rejects narration receipts that point at video sources', () => {
    expect(importRecordingTakeSchema.safeParse({
      expectedRevision: 3,
      receipt: {
        ...receipt,
        original: { ...receipt.original, kind: 'video' },
        processed: { ...receipt.processed, kind: 'video' },
      },
    }).success).toBe(false)
  })
})

describe('voiceover generation receipt schema', () => {
  const receipt = {
    schemaVersion: 1,
    kind: 'voiceover-generation',
    audio: {
      assetId: 'drive-ak-ui-voiceover',
      kind: 'audio',
      label: 'AK UI voiceover',
      provider: 'drive',
      sha256: 'd'.repeat(64),
    },
    campaignId: 'ak-ui-launch',
    durationMs: 4200,
    provider: {
      id: 'minimax',
      model: 'speech-2.8-hd',
      receipt: `minimax:sha256:${'e'.repeat(64)}`,
      speed: 1.04,
      voiceId: 'presenter-female',
      voiceKind: 'preset',
    },
    sourceRevision: 3,
    timing: {
      granularity: 'segment',
      words: [{ endMs: 4200, startMs: 0, text: '这是第一段旁白' }],
    },
    warnings: [],
  } as const

  it('accepts an integrity-pinned preset voiceover', () => {
    const input = { expectedRevision: 3, receipt }
    expect(importVoiceoverGenerationSchema.parse(input)).toEqual(input)
  })

  it('requires a consent receipt for cloned voices', () => {
    expect(importVoiceoverGenerationSchema.safeParse({
      expectedRevision: 3,
      receipt: {
        ...receipt,
        provider: { ...receipt.provider, voiceKind: 'cloned' },
      },
    }).success).toBe(false)
  })

  it('rejects overlapping timing entries', () => {
    expect(importVoiceoverGenerationSchema.safeParse({
      expectedRevision: 3,
      receipt: {
        ...receipt,
        timing: {
          granularity: 'word',
          words: [
            { endMs: 1200, startMs: 0, text: '第一段' },
            { endMs: 1600, startMs: 1000, text: '重叠' },
          ],
        },
      },
    }).success).toBe(false)
  })
})
