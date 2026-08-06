import { describe, expect, it } from 'vitest'
import { importCampaignCoversSchema } from './studio-schemas'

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
  it('accepts the versioned generator receipt', () => {
    expect(importCampaignCoversSchema.parse(validInput)).toEqual(validInput)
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
