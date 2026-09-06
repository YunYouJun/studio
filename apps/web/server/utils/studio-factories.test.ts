import { describe, expect, it } from 'vitest'
import {
  createCampaign,
  createCampaignContentSource,
  createContentSeries,
  createPlanningCampaign,
  createPublicationPack,
  createStudioReceipt,
} from './studio-factories'

describe('studio factories', () => {
  it('creates a lightweight planning campaign without fabricated execution fields', () => {
    const campaign = createPlanningCampaign({
      projectId: 'studio-project',
      projectUrl: 'https://github.com/YunYouJun/studio',
      promotionReason: 'The planning queue is ready to use',
      title: 'Introduce the planning workflow',
    })

    expect(campaign).toMatchObject({
      nextAction: '',
      projectId: 'studio-project',
      publications: [],
      stage: 'candidate',
      summary: '',
      targetPlatforms: [],
    })
  })

  it('creates a campaign with one publication per selected platform', () => {
    const campaign = createCampaign({
      nextAction: 'Record the demo',
      projectUrl: 'https://github.com/YunYouJun/studio',
      summary: 'A creator operations workbench.',
      targetPlatforms: ['bilibili', 'douyin', 'xiaohongshu'],
      title: 'Studio launch',
    })

    expect(campaign.id).toMatch(/^studio-launch-/)
    expect(campaign.publications).toEqual([
      { platform: 'bilibili', status: 'planned' },
      { platform: 'douyin', status: 'planned' },
      { platform: 'xiaohongshu', status: 'planned' },
    ])
    expect(campaign.revision).toBe(1)
  })

  it('copies immutable content sources and assets into a follow-up campaign', () => {
    const source = createCampaign({
      nextAction: 'Prepare source materials',
      projectUrl: 'https://github.com/YunYouJun/ak-ui',
      summary: 'The canonical ak-ui launch source.',
      targetPlatforms: ['x'],
      title: 'ak-ui revival',
    })
    source.assets = [{
      assetId: 'drive-ak-ui-gif',
      kind: 'image',
      label: 'X launch GIF',
      provider: 'drive',
      sha256: 'a'.repeat(64),
    }]
    source.content = createCampaignContentSource({
      brief: { label: 'Brief', markdown: 'Canonical brief' },
      script: { label: 'Script', markdown: 'Canonical script' },
      storyboard: { label: 'Storyboard', markdown: 'Canonical storyboard' },
      variants: [],
      videoPreviews: [],
    }, 1)

    const followUp = createCampaign({
      nextAction: 'Review X then Bilibili',
      publicationQueue: [
        { id: 'wave-1-x', label: '1. X', platforms: ['x'] },
        { id: 'wave-2-bilibili', label: '2. Bilibili', platforms: ['bilibili'] },
      ],
      projectUrl: source.projectUrl,
      summary: 'A focused social launch.',
      targetPlatforms: ['x', 'bilibili'],
      title: 'ak-ui social launch',
    }, source)

    expect(followUp.content?.sourceRevision).toBe(1)
    expect(followUp.assets).toEqual(source.assets)
    expect(followUp.assets).not.toBe(source.assets)
    expect(followUp.content).not.toBe(source.content)
    expect(followUp.publications.map(item => item.platform)).toEqual(['x', 'bilibili'])
    expect(followUp.publicationQueue?.map(wave => wave.platforms[0])).toEqual(['x', 'bilibili'])
  })

  it('marks generated skill output as approval-gated', () => {
    const receipt = createStudioReceipt({
      artifacts: [{ kind: 'copy', ref: 'drive://packs/campaign-1/x.md' }],
      campaignId: 'campaign-1',
      invocationId: 'invoke-1',
      kind: 'skill_run',
      requiresApproval: true,
      retryable: false,
      skillId: 'publish-content',
      status: 'requires_action',
      summary: 'Draft package generated',
      warnings: [],
    })

    expect(receipt.requiresApproval).toBe(true)
    expect(receipt).toMatchObject({ invocationId: 'invoke-1', retryable: false, warnings: [] })
    expect(receipt.id).toMatch(/^receipt-/)
  })

  it('creates a durable content series and a series-scoped receipt', () => {
    const series = createContentSeries({
      defaultPlatforms: ['bilibili', 'douyin'],
      nextAction: 'Choose the first episode',
      summary: 'A recurring series for playful developer tools.',
      tagline: 'Turn strange ideas into playful websites',
      title: 'Dream Workshop',
      voiceoverProfile: {
        defaultVoice: {
          label: '小云·俏皮萌妹',
          speed: 1,
          voiceId: 'qiaopi_mengmei',
          voiceKind: 'preset',
        },
        model: 'speech-2.8-hd',
        provider: 'minimax',
      },
    })
    const receipt = createStudioReceipt({
      kind: 'series_created',
      seriesId: series.id,
      summary: `Created ${series.title}`,
    })

    expect(series.id).toMatch(/^dream-workshop-/)
    expect(series.status).toBe('active')
    expect(series.voiceoverProfile?.defaultVoice.voiceId).toBe('qiaopi_mengmei')
    expect(receipt).toMatchObject({ kind: 'series_created', seriesId: series.id })
    expect(receipt.campaignId).toBeUndefined()
  })

  it('hashes Xiaohongshu format, CTA and media order into the durable pack', () => {
    const input = {
      assetIds: ['cover-first', 'detail-second'],
      body: 'A reviewable note body.',
      coverText: 'First image copy',
      ctaText: 'Which detail should I explain next?',
      format: 'note' as const,
      summary: 'Review the selected note variant',
      tags: ['creator-tools'],
      title: 'A searchable Xiaohongshu title',
    }
    const pack = createPublicationPack(input, 3, new Date('2026-08-07T00:00:00.000Z'))
    const reordered = createPublicationPack({
      ...input,
      assetIds: [...input.assetIds].reverse(),
    }, 3, new Date('2026-08-07T00:00:00.000Z'))

    expect(pack).toMatchObject({
      ctaText: input.ctaText,
      format: 'note',
    })
    expect(pack.contentHash).not.toBe(reordered.contentHash)
  })

  it('includes the pinned Markdown source in the publication pack hash', () => {
    const input = {
      assetIds: [],
      body: '共用的博客与公众号正文。',
      source: {
        branch: 'valaxy',
        contentHash: 'b'.repeat(64),
        path: 'pages/_drafts/studio.md',
        provider: 'github' as const,
        repository: 'YunYouJun/yunyoujun.github.io',
        revision: 'a'.repeat(40),
      },
      summary: '分享摘要',
      tags: ['Studio'],
      title: 'Studio 发布流',
    }
    const first = createPublicationPack(input, 3, new Date('2026-08-17T00:00:00.000Z'))
    const refreshed = createPublicationPack({
      ...input,
      source: { ...input.source, revision: 'c'.repeat(40) },
    }, 3, new Date('2026-08-17T00:00:00.000Z'))

    expect(first.source).toEqual(input.source)
    expect(first.contentHash).not.toBe(refreshed.contentHash)
  })

  it('binds documents, previews and reused vertical variants to one source revision', () => {
    const content = createCampaignContentSource({
      brief: { label: 'Brief', markdown: '# Brief' },
      script: { label: 'Script', markdown: '# Script' },
      storyboard: { label: 'Storyboard', markdown: '# Storyboard' },
      variants: [{
        aspectRatio: '9:16',
        durationTargetMs: 60000,
        id: 'douyin-vertical',
        label: 'Douyin vertical',
        notes: ['Reframe the terminal details inside the vertical safe area.'],
        platform: 'douyin',
        sharedBeatIds: ['hook', 'skill', 'close'],
        sourcePreviewId: 'landscape-master',
        strategy: 'reframe',
      }],
      videoPreviews: [{
        artifactRef: 'studio://video/ak-ui/index.motion.json',
        aspectRatio: '16:9',
        durationMs: 79370,
        id: 'landscape-master',
        label: 'Landscape master',
        status: 'preview',
      }],
    }, 4, new Date('2026-08-12T00:00:00.000Z'))

    expect(content.sourceRevision).toBe(4)
    expect(content.videoPreviews[0]?.sourceRevision).toBe(4)
    expect(content.variants[0]).toMatchObject({ sourcePreviewId: 'landscape-master', sourceRevision: 4 })
    expect(content.contentHash).toMatch(/^[a-f\d]{64}$/)
  })
})
