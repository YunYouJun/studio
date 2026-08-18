import type { Campaign, CampaignContentSource, PublicationPack } from './types'
import { describe, expect, it } from 'vitest'
import {
  composeCampaign,
  createCampaignControlRecord,
  createCampaignWorkspace,
  createStudioContentRepositoryFiles,
  decodeCampaignWorkspace,
  encodeCampaignWorkspace,
} from './workspace'

const sha = 'a'.repeat(64)

function createContent(): CampaignContentSource {
  const document = <Kind extends 'brief' | 'script' | 'storyboard'>(kind: Kind, markdown: string) => ({
    contentHash: sha,
    kind,
    label: kind,
    markdown,
    sourceRevision: 2,
  })
  return {
    brief: document('brief', '# Brief\r\n\r\nText'),
    contentHash: sha,
    script: document('script', '# Script'),
    sourceRevision: 2,
    storyboard: document('storyboard', '# Storyboard'),
    updatedAt: '2026-08-18T12:00:00.000Z',
    variants: [],
    videoPreviews: [],
  }
}

function createPack(): PublicationPack {
  return {
    assetIds: ['asset-1'],
    body: 'Hello Git workspace',
    contentHash: sha,
    preparedAt: '2026-08-18T12:00:00.000Z',
    sourceRevision: 2,
    summary: 'summary',
    tags: ['studio'],
    title: 'Studio',
  }
}

function createCampaign(): Campaign {
  return {
    assets: [{ assetId: 'asset-1', kind: 'video', label: 'Demo', provider: 'drive', sha256: sha }],
    content: createContent(),
    createdAt: '2026-08-18T10:00:00.000Z',
    id: 'studio-git-content',
    nextAction: 'Push the checkpoint',
    projectUrl: 'https://github.com/YunYouJun/studio',
    publications: [{ pack: createPack(), platform: 'x', status: 'ready' }],
    revision: 3,
    stage: 'prepared',
    summary: 'Move editable content to Git.',
    targetPlatforms: ['x'],
    title: 'Studio Git content',
    updatedAt: '2026-08-18T12:00:00.000Z',
  }
}

describe('campaign workspace codec', () => {
  it('defines a portable content repository marker', () => {
    expect(createStudioContentRepositoryFiles()).toEqual({
      '.gitignore': '.studio/\n',
      'studio.json': '{\n  "kind": "yunyoujun-studio-content",\n  "schemaVersion": 1\n}\n',
    })
  })

  it('round-trips editable content through deterministic files', () => {
    const workspace = createCampaignWorkspace(createCampaign(), [{
      assetIds: ['asset-1'],
      body: 'Share body',
      destinationUrl: 'https://example.com/share',
      id: 'share',
      title: 'Share',
    }])
    const files = encodeCampaignWorkspace(workspace)

    expect(Object.keys(files)).toEqual([
      'campaigns/studio-git-content/assets.json',
      'campaigns/studio-git-content/campaign.json',
      'campaigns/studio-git-content/brief.md',
      'campaigns/studio-git-content/script.md',
      'campaigns/studio-git-content/storyboard.md',
      'campaigns/studio-git-content/platforms/x.md',
    ])
    expect(files['campaigns/studio-git-content/brief.md']).toBe('# Brief\n\nText\n')
    expect(decodeCampaignWorkspace(files, workspace.campaignId)).toEqual({
      ...workspace,
      source: {
        ...workspace.source,
        brief: { ...workspace.source!.brief, markdown: '# Brief\n\nText' },
      },
    })
    expect(encodeCampaignWorkspace(decodeCampaignWorkspace(files, workspace.campaignId))).toEqual(files)
  })

  it('composes database controls with Git content', () => {
    const campaign = createCampaign()
    const workspace = createCampaignWorkspace(campaign)
    const control = createCampaignControlRecord(campaign, {
      branch: 'main',
      commitSha: 'b'.repeat(40),
      path: 'campaigns/studio-git-content',
      provider: 'git',
      repository: 'YunYouJun/studio-content',
      treeSha: 'c'.repeat(40),
    })

    expect(control.publications[0]).not.toHaveProperty('pack')
    expect(composeCampaign(control, workspace)).toEqual(campaign)
    expect(() => composeCampaign(control, {
      ...workspace,
      publications: [{ ...workspace.publications[0]!, platform: 'bilibili' }],
    })).toThrow('do not match')
  })

  it('rejects path-unsafe campaign identities', () => {
    const workspace = createCampaignWorkspace({ ...createCampaign(), id: '../escape' })
    expect(() => encodeCampaignWorkspace(workspace)).toThrow('path-safe')
  })
})
