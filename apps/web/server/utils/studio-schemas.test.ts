import { describe, expect, it } from 'vitest'
import {
  campaignSchema,
  createCampaignSchema,
  importCampaignCoversSchema,
  platformSchema,
  publicationPackSchema,
  skillReceiptSchema,
} from './studio-schemas'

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
  it('accepts Xiaohongshu as a campaign publication target', () => {
    expect(platformSchema.parse('xiaohongshu')).toBe('xiaohongshu')
    expect(createCampaignSchema.safeParse({
      nextAction: 'Prepare the Xiaohongshu note pack',
      projectUrl: 'https://github.com/YunYouJun/studio',
      summary: 'A creator operations workbench.',
      targetPlatforms: ['xiaohongshu'],
      title: 'Studio launch',
    }).success).toBe(true)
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
