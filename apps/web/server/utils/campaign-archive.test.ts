import type { Campaign } from '@yunyoujun/studio-core'
import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { createCampaignArchiveArtifact, createCampaignArchivePlan } from './campaign-archive'
import { createArchiveReview } from './campaign-archive-review'

function createCampaign(): Campaign {
  return {
    assets: [{
      assetId: 'asset-cover',
      kind: 'image',
      label: 'Cover',
      provider: 'drive',
      sha256: 'a'.repeat(64),
    }],
    content: {
      brief: { contentHash: '1'.repeat(64), kind: 'brief', label: 'Brief', markdown: 'Brief', sourceRevision: 2 },
      contentHash: '2'.repeat(64),
      script: { contentHash: '3'.repeat(64), kind: 'script', label: 'Script', markdown: 'Script', sourceRevision: 2 },
      sourceRevision: 2,
      storyboard: { contentHash: '4'.repeat(64), kind: 'storyboard', label: 'Storyboard', markdown: 'Storyboard', sourceRevision: 2 },
      updatedAt: '2026-08-17T00:00:00.000Z',
      variants: [],
      videoPreviews: [],
    },
    createdAt: '2026-08-17T00:00:00.000Z',
    id: 'campaign-1',
    nextAction: 'Archive the campaign',
    projectUrl: 'https://example.com/project',
    publications: [
      {
        pack: {
          assetIds: ['asset-cover'],
          body: 'A platform-specific body.',
          contentHash: 'b'.repeat(64),
          preparedAt: '2026-08-17T00:00:00.000Z',
          sourceRevision: 2,
          summary: 'Summary',
          tags: ['studio'],
          title: 'Launch title',
        },
        platform: 'x',
        status: 'ready',
      },
      { platform: 'bilibili', status: 'planned' },
    ],
    revision: 7,
    stage: 'prepared',
    summary: 'Campaign summary',
    targetPlatforms: ['x'],
    title: 'Campaign',
    updatedAt: '2026-08-17T00:00:00.000Z',
  }
}

function createInput() {
  return {
    archiveId: 'archive-001',
    archiveVersion: '2026.08.17.1',
    campaign: createCampaign(),
    contentRef: {
      branch: 'main',
      commitSha: '5'.repeat(40),
      path: 'campaigns/campaign-1',
      provider: 'git' as const,
      repository: 'YunYouJun/studio-content',
      treeSha: '6'.repeat(40),
    },
    createdAt: new Date('2026-08-17T01:00:00.000Z'),
    handoffs: [{
      assetIds: ['asset-cover'],
      body: 'A short introduction for the group.',
      destinationUrl: 'https://example.com/project',
      id: 'qq-group',
      title: 'QQ 群转发',
    }],
    platforms: ['x'] as const,
  }
}

describe('createCampaignArchivePlan', () => {
  it('creates deterministic selected Markdown and stable media references', () => {
    const input = createInput()
    const first = createCampaignArchivePlan(input)
    const second = createCampaignArchivePlan(input)

    expect(first).toEqual(second)
    expect(first.inputHash).toMatch(/^[a-f\d]{64}$/u)
    expect(first.manifestHash).toMatch(/^[a-f\d]{64}$/u)
    expect(first.manifest.archiveVersion).toBe('2026.08.17.1')
    expect(first.manifest.platforms).toEqual([{
      assetIds: ['asset-cover'],
      contentHash: 'b'.repeat(64),
      path: 'platforms/x.md',
      platform: 'x',
      sourceRevision: 2,
    }])
    expect(first.manifest.handoffs).toEqual([expect.objectContaining({
      assetIds: ['asset-cover'],
      destinationUrl: 'https://example.com/project',
      id: 'qq-group',
      path: 'handoffs/qq-group.md',
    })])
    expect(first.manifest.assets).toEqual([{
      assetId: 'asset-cover',
      kind: 'image',
      label: 'Cover',
      sha256: 'a'.repeat(64),
    }])
    expect(first.textFiles.map(file => file.path)).toEqual([
      'handoffs/qq-group.md',
      'platforms/x.md',
      'manifest.json',
    ])
    expect(first.textFiles.some(file => file.path.startsWith('source/'))).toBe(false)
  })

  it('keeps input identity stable across archive IDs, versions and timestamps', () => {
    const first = createCampaignArchivePlan(createInput())
    const second = createCampaignArchivePlan({
      ...createInput(),
      archiveId: 'archive-002',
      archiveVersion: '2026.08.17.2',
      createdAt: new Date('2026-08-17T02:00:00.000Z'),
    })

    expect(first.inputHash).toBe(second.inputHash)
    expect(first.manifestHash).not.toBe(second.manifestHash)
  })

  it('serializes a deterministic canonical text artifact for Drive', () => {
    const artifact = createCampaignArchiveArtifact(createCampaignArchivePlan(createInput()))
    expect(artifact.name).toBe('campaign-campaign-1-2026.08.17.1.archive.json')
    expect(artifact.mediaType).toBe('application/json')
    expect(artifact.byteLength).toBe(Buffer.byteLength(artifact.content))
    expect(artifact.sha256).toMatch(/^[a-f\d]{64}$/u)
    expect(JSON.parse(artifact.content)).toEqual(expect.objectContaining({
      manifestHash: expect.any(String),
      schema: 'studio-campaign-archive/v1',
    }))
  })

  it('archives only selected platforms', () => {
    const plan = createCampaignArchivePlan({ ...createInput(), handoffs: [], platforms: ['x'] })
    expect(plan.manifest.platforms.map(item => item.platform)).toEqual(['x'])
    expect(plan.textFiles.map(item => item.path)).not.toContain('platforms/bilibili.md')
  })

  it('requires selected deliverables and a prepared selected platform pack', () => {
    expect(() => createCampaignArchivePlan({ ...createInput(), handoffs: [], platforms: [] }))
      .toThrow('at least one selected deliverable')
    expect(() => createCampaignArchivePlan({ ...createInput(), handoffs: [], platforms: ['bilibili'] }))
      .toThrow('no prepared publication pack')
  })

  it('requires immutable attached assets and verified handoff URLs', () => {
    const missingHash = createInput()
    delete missingHash.campaign.assets[0]?.sha256
    expect(() => createCampaignArchivePlan(missingHash)).toThrow('missing an immutable SHA-256')

    expect(() => createCampaignArchivePlan({
      ...createInput(),
      handoffs: [{
        body: 'Share copy',
        destinationUrl: 'javascript:alert(1)',
        id: 'qq-group',
        title: 'QQ 群转发',
      }],
    })).toThrow('destination URL is invalid')
  })

  it('validates the shared display and ZIP version format', () => {
    expect(() => createCampaignArchivePlan({ ...createInput(), archiveVersion: 'v1.0.0' }))
      .toThrow('YYYY.MM.DD.N')
  })
})

describe('immutable archive review', () => {
  it('previews the archived title, body and media even after the editable campaign changes', () => {
    const input = createInput()
    input.campaign.publications[0]!.pack!.title = 'A title with "quotes" and 中文'
    input.campaign.publications[0]!.pack!.body = 'Line one.\n\n<script>alert("text only")</script>\n#tag'
    const plan = createCampaignArchivePlan(input)
    input.campaign.publications[0]!.pack!.body = 'New unsent draft'
    const review = createArchiveReview(plan.manifest, plan.textFiles)
    expect(review.items[0]).toMatchObject({
      id: 'platform:x',
      platform: 'x',
      title: 'A title with "quotes" and 中文',
      body: 'Line one.\n\n<script>alert("text only")</script>\n#tag',
      assets: [{ assetId: 'asset-cover', url: `/api/drive/items/asset-cover/download?sha256=${'a'.repeat(64)}` }],
    })
    expect(review.items[1]).toMatchObject({ id: 'handoff:qq-group', title: 'QQ 群转发', body: 'A short introduction for the group.', destinationUrl: 'https://example.com/project' })
    expect(JSON.stringify(review)).not.toContain('New unsent draft')
  })

  it('rejects modified or missing text instead of presenting an editable fallback', () => {
    const plan = createCampaignArchivePlan(createInput())
    expect(() => createArchiveReview(plan.manifest, plan.textFiles.map(file => ({ ...file, content: `${file.content}modified` })))).toThrow('does not match')
    expect(() => createArchiveReview(plan.manifest, [])).toThrow('does not match')
  })

  it('rejects ambiguous paths, changed platform bindings and missing media', () => {
    const plan = createCampaignArchivePlan(createInput())
    expect(() => createArchiveReview(plan.manifest, [...plan.textFiles, plan.textFiles[0]!])).toThrow('duplicate')
    expect(() => createArchiveReview({ ...plan.manifest, platforms: plan.manifest.platforms.map(item => ({ ...item, contentHash: 'f'.repeat(64) })) }, plan.textFiles)).toThrow('binding changed')
    expect(() => createArchiveReview({ ...plan.manifest, assets: [] }, plan.textFiles)).toThrow('media binding')
  })
})
