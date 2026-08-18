import type { Campaign } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import {
  createCampaignGitMigrationPlan,
  createMigratedCampaignControl,
  validateLegacyArchiveBindings,
} from './campaign-git-migration'

const sha256 = 'a'.repeat(64)

function campaign(): Campaign {
  return {
    assets: [],
    createdAt: '2026-08-18T10:00:00.000Z',
    id: 'git-cutover',
    nextAction: 'Migrate content',
    projectUrl: 'https://github.com/YunYouJun/studio',
    publications: [{
      pack: {
        assetIds: [],
        body: 'Git-backed publication',
        contentHash: sha256,
        preparedAt: '2026-08-18T11:00:00.000Z',
        sourceRevision: 1,
        summary: 'Summary',
        tags: [],
        title: 'Title',
      },
      platform: 'x',
      status: 'ready',
    }],
    revision: 4,
    stage: 'prepared',
    summary: 'One-time Git cutover',
    targetPlatforms: ['x'],
    title: 'Git cutover',
    updatedAt: '2026-08-18T11:00:00.000Z',
  }
}

describe('campaign Git migration plan', () => {
  it('moves packs and handoffs to Git while keeping publication controls in CloudBase', () => {
    const source = campaign()
    const { assets: _assets, publications: _publications, ...metadata } = source
    const plan = createCampaignGitMigrationPlan(
      [{ ...metadata, _id: 'campaign-document', ownerUid: 'owner' }],
      [{
        _id: 'draft-document',
        assets: source.assets,
        campaignId: source.id,
        draftRevision: 2,
        handoffs: [{
          assetIds: [],
          body: 'Send this',
          destinationUrl: 'https://example.com',
          id: 'share',
          title: 'Share',
        }],
        ownerUid: 'owner',
        publications: source.publications,
        updatedAt: source.updatedAt,
      }],
    )
    const item = plan.campaigns[0]!
    const control = createMigratedCampaignControl(item.campaign, {
      branch: 'main',
      commitSha: 'b'.repeat(40),
      path: 'campaigns/git-cutover',
      provider: 'git',
      repository: 'YunYouJun/studio-content',
      treeSha: 'c'.repeat(40),
    })

    expect(item.workspace.publications[0]?.pack.body).toBe('Git-backed publication')
    expect(item.workspace.handoffs[0]?.body).toBe('Send this')
    expect(control.publications).toEqual([{ platform: 'x', status: 'ready' }])
    expect(control.revision).toBe(4)
  })

  it('rejects orphan drafts instead of silently dropping data', () => {
    expect(() => createCampaignGitMigrationPlan([], [{
      _id: 'draft-document',
      assets: [],
      campaignId: 'orphan',
      handoffs: [],
      publications: [],
      updatedAt: '2026-08-18T11:00:00.000Z',
    }])).toThrow('orphan draft')
  })

  it('binds only legacy archives whose deliverable hashes still match the working copy', () => {
    const source = campaign()
    const plan = createCampaignGitMigrationPlan(
      [{ ...source, _id: 'campaign-document', ownerUid: 'owner' }],
      [],
    )
    const binding = validateLegacyArchiveBindings(plan, [{
      _id: 'archive-document',
      archiveId: 'archive-1',
      archiveVersion: '2026.08.18.1',
      campaignId: source.id,
      createdAt: source.updatedAt,
      deliverables: [{
        assetHashes: {},
        contentHash: sha256,
        id: 'platform:x',
        kind: 'platform',
        platform: 'x',
        status: 'approved',
      }],
      ownerUid: 'owner',
    }])

    expect(binding).toEqual([{
      archiveDocumentId: 'archive-document',
      archiveId: 'archive-1',
      campaignId: 'git-cutover',
    }])

    expect(() => validateLegacyArchiveBindings(plan, [{
      _id: 'archive-document',
      archiveId: 'archive-1',
      archiveVersion: '2026.08.18.1',
      campaignId: source.id,
      createdAt: source.updatedAt,
      deliverables: [{
        assetHashes: {},
        contentHash: 'b'.repeat(64),
        id: 'platform:x',
        kind: 'platform',
        platform: 'x',
        status: 'approved',
      }],
      ownerUid: 'owner',
    }])).toThrow('differs from the cutover working copy')
  })
})
