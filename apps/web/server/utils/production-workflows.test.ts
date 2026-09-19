import type { Campaign } from '@yunyoujun/studio-core'
import { composeCampaign, createCampaignControlRecord, createCampaignWorkspace, createMeasurementReport, decodeCampaignWorkspace, encodeCampaignWorkspace, getPublicationReviewTasks, isReviewNoteCurrent } from '@yunyoujun/studio-core'
import { describe, expect, it } from 'vitest'
import { importMasterReceipt } from './master-receipt'
import { applyProductionAdoption, prepareProductionAdoption } from './production-adoption'
import { productionAdoptionSchema, recordMeasurementSchema } from './production-schemas'
import { addCampaignReviewNote, recordCampaignMeasurement } from './production-workflows'
import { createCampaignContentSource } from './studio-factories'
import { campaignControlRecordSchema, campaignSchema, masterReceiptSchema } from './studio-schemas'

const now = new Date('2026-09-19T12:00:00Z')
const sha = 'a'.repeat(64)
function campaign(): Campaign {
  const document = { label: '制作稿', markdown: 'Private production text' }
  return {
    id: 'production-test',
    revision: 3,
    title: 'Private title',
    summary: 'Verified summary',
    nextAction: '',
    stage: 'recorded',
    projectUrl: 'https://example.com',
    createdAt: '2026-09-10T00:00:00Z',
    updatedAt: '2026-09-10T00:00:00Z',
    targetPlatforms: ['bilibili'],
    publications: [{ platform: 'bilibili', status: 'published', url: 'https://www.bilibili.com/video/BV1xx411c7mD', publishedAt: '2026-09-10T00:00:00Z' }],
    assets: [{ assetId: 'video', kind: 'video', provider: 'drive', label: '母版', sha256: sha }],
    content: createCampaignContentSource({ brief: document, script: document, storyboard: document, variants: [], videoPreviews: [{ id: 'master', assetId: 'video', artifactRef: 'video', label: '母版', aspectRatio: '16:9', durationMs: 10000, status: 'ready' }] }, 2),
  }
}
function adoption() {
  return productionAdoptionSchema.parse({
    expectedRevision: 3,
    expectedSourceRevision: 2,
    mode: 'preview',
    brief: 'Adopted brief',
    script: 'Adopted script',
    storyboard: 'Adopted storyboard',
    source: { url: 'https://example.feishu.cn/docx/adopted', retrievedAt: '2026-09-19T10:00:00Z', version: '8' },
  })
}

describe('production adoption', () => {
  it('previews without mutation, then checkpoints provenance and invalidates older video readiness', () => {
    const current = campaign()
    const before = structuredClone(current)
    const proposal = prepareProductionAdoption(current, adoption(), now)
    expect(current).toEqual(before)
    const update = applyProductionAdoption(current, { ...adoption(), mode: 'apply', proposalHash: proposal.proposalHash }, now)
    expect(update.content.sourceRevision).toBe(3)
    expect(update.content.script.provenance).toMatchObject({ version: '8', adoptedAt: now.toISOString() })
    expect(update.content.videoPreviews[0]?.status).toBe('draft')
    expect(update.publications).toEqual(current.publications)
    const next = campaignSchema.parse({ ...current, ...update })
    const workspace = createCampaignWorkspace(next)
    expect(decodeCampaignWorkspace(encodeCampaignWorkspace(workspace), next.id).source?.script.provenance).toEqual(update.content.script.provenance)
  })

  it('rejects stale, altered, unpreviewed and no-op adoption', () => {
    const current = campaign()
    const preview = prepareProductionAdoption(current, adoption(), now)
    for (const input of [
      { ...adoption(), mode: 'apply' as const },
      { ...adoption(), mode: 'apply' as const, proposalHash: preview.proposalHash, script: 'Changed after preview' },
      { ...adoption(), expectedSourceRevision: 1 },
      { ...adoption(), expectedRevision: 2 },
      { ...adoption(), brief: current.content!.brief.markdown, script: current.content!.script.markdown, storyboard: current.content!.storyboard.markdown },
    ]) expect(() => applyProductionAdoption(current, input, now)).toThrow()
  })
})

describe('versioned review and measurements', () => {
  it('pins timecoded comments, preserves them in controls and marks old versions stale', () => {
    const current = campaign()
    const input = { expectedRevision: 3, assetId: 'video', sha256: sha, sourceRevision: 2, previewId: 'master', timeMs: 2300, text: '字幕挡住按钮' }
    const update = addCampaignReviewNote(current, input, now)
    const next = { ...current, ...update }
    const note = update.reviewNotes![0]!
    expect(isReviewNoteCurrent(next, note)).toBe(true)
    expect(isReviewNoteCurrent({ ...next, content: { ...next.content!, sourceRevision: 3 } }, note)).toBe(false)
    for (const patch of [{ timeMs: 10000 }, { sha256: 'b'.repeat(64) }, { sourceRevision: 1 }, { expectedRevision: 2 }])
      expect(() => addCampaignReviewNote(current, { ...input, ...patch }, now)).toThrow()
    const control = campaignControlRecordSchema.parse(createCampaignControlRecord(next, { provider: 'git', repository: 'private/content', branch: 'main', path: 'campaigns/production-test', commitSha: 'a'.repeat(40), treeSha: 'b'.repeat(40) }))
    const workspace = createCampaignWorkspace(next)
    expect(composeCampaign(control, workspace).reviewNotes).toEqual(update.reviewNotes)
    expect(encodeCampaignWorkspace(workspace)).toEqual(encodeCampaignWorkspace(createCampaignWorkspace(current)))
  })

  it('derives only real publication deadlines and records measured zero without filling unknowns', () => {
    const current = campaign()
    expect(getPublicationReviewTasks(current, now).map(task => task.status)).toEqual(['due', 'due'])
    expect(getPublicationReviewTasks({ ...current, publications: [{ platform: 'bilibili', status: 'publishing' }] }, now)).toEqual([])
    const input = recordMeasurementSchema.parse({ expectedRevision: 3, platform: 'bilibili', publicationUrl: current.publications[0]!.url, window: '24h', observedAt: now.toISOString(), views: 0 })
    const update = recordCampaignMeasurement(current, input, now)
    expect(update.measurements![0]).not.toHaveProperty('favorites')
    const tasks = getPublicationReviewTasks({ ...current, ...update }, now)
    expect(tasks[0]?.status).toBe('recorded')
    expect(tasks[1]?.status).toBe('due')
    const report = createMeasurementReport({ ...current, ...update })
    expect(report).toContain('| 0 | — |')
    expect(report).not.toContain('Private')
    expect(report).not.toContain(current.id)
    for (const patch of [{ publicationUrl: 'https://example.com/other' }, { observedAt: '2026-09-10T01:00:00Z' }, { observedAt: '2026-09-20T00:00:00Z' }, { expectedRevision: 2 }])
      expect(() => recordCampaignMeasurement(current, { ...input, ...patch }, now)).toThrow()
    expect(recordMeasurementSchema.safeParse({ ...input, completionRate: 101 }).success).toBe(false)
    expect(recordMeasurementSchema.safeParse({ ...input, views: undefined }).success).toBe(false)
    expect(recordCampaignMeasurement({ ...current, ...update }, { ...input, views: 42 }, now).measurements).toHaveLength(1)
  })
})

describe('renderer-neutral master evidence', () => {
  it('accepts exact source and bytes, preserving evidence through the Git codec', () => {
    const current = campaign()
    const production = {
      engine: 'chatcut' as const,
      engineVersion: 'observed-version',
      projectRef: 'chatcut:project-123',
      inputSourceRevision: 2,
      inputContentHash: current.content!.contentHash,
      inputAssets: [{ assetId: 'video', sha256: sha }],
      verification: { durationMs: 10000, width: 1920, height: 1080, hasAudio: true, sha256: sha, verifiedAt: now.toISOString() },
    }
    const input = masterReceiptSchema.parse({ campaignId: current.id, assets: current.assets, content: { ...current.content, expectedRevision: 3, expectedSourceRevision: 2, videoPreviews: [{ ...current.content!.videoPreviews[0], production }] } })
    const updated = importMasterReceipt(current, input)
    expect(updated.content.videoPreviews[0]?.production).toEqual(production)
    const workspace = createCampaignWorkspace({ ...current, ...updated })
    expect(decodeCampaignWorkspace(encodeCampaignWorkspace(workspace), current.id).source?.videoPreviews[0]?.production).toEqual(production)
    for (const patch of [{ inputContentHash: 'b'.repeat(64) }, { inputSourceRevision: 1 }, { subtitleAssetId: 'missing' }, { verification: { ...production.verification, sha256: 'b'.repeat(64) } }, { verification: { ...production.verification, height: 1920 } }]) {
      const changed = structuredClone(input)
      changed.content.videoPreviews[0]!.production = { ...production, ...patch }
      expect(() => importMasterReceipt(current, changed)).toThrow()
    }
    const edited = structuredClone(input)
    edited.content.script.markdown = 'An unverified new script'
    expect(() => importMasterReceipt(current, edited)).toThrow(/Adopt changed production text/)

    const imported = { ...current, ...updated }
    const retain = masterReceiptSchema.parse({ campaignId: current.id, assets: current.assets, content: { ...updated.content, expectedRevision: 3, expectedSourceRevision: 3 } })
    expect(() => importMasterReceipt(imported, retain)).not.toThrow()
    imported.content.videoPreviews[0]!.status = 'draft'
    expect(() => importMasterReceipt(imported, retain)).toThrow(/another source/)
  })
})
