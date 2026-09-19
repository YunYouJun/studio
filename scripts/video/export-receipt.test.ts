import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildMasterReceipt, verifyExports } from './export-receipt.mjs'

let directory: string
afterEach(async () => {
  if (directory)
    await rm(directory, { recursive: true, force: true })
})

describe('external editor receipts', () => {
  it('verifies outputs, refuses missing/changed Drive bytes and builds the existing import envelope', async () => {
    directory = await mkdtemp(join(tmpdir(), 'studio-video-test-'))
    await writeFile(join(directory, 'video.mp4'), 'test media bytes')
    await writeFile(join(directory, 'video.srt'), '1\n00:00:00,000 --> 00:00:01,000\nHello\n')
    const request = {
      campaignId: 'test',
      sourceRevision: 2,
      sourceHash: 'a'.repeat(64),
      engine: 'chatcut',
      engineVersion: 'test-version',
      projectRef: 'chatcut:test',
      inputAssets: [],
      allowSilent: false,
      targets: [{ id: 'master', label: '母版', path: 'video.mp4', subtitlePath: 'video.srt', aspectRatio: '16:9', width: 1920, height: 1080, durationTargetMs: 10000 }],
    }
    const probe = () => ({ width: 1920, height: 1080, durationMs: 10000, audioStreamCount: 1 })
    const verification = await verifyExports(request, directory, probe)
    expect(verification.artifacts).toHaveLength(2)
    expect(verification.state).toBe('awaiting-drive-assets')
    await expect(verifyExports(request, directory, () => ({ ...probe(), audioStreamCount: 0 }))).rejects.toThrow('Audio is missing')
    await expect(verifyExports({ ...request, targets: [...request.targets, { ...request.targets[0], id: 'missing', path: 'missing.mp4' }] }, directory, probe)).rejects.toThrow()
    const document = { label: 'Test', markdown: 'Script' }
    const campaign = { id: 'test', revision: 5, assets: [], content: { sourceRevision: 2, contentHash: request.sourceHash, brief: document, script: document, storyboard: document, variants: [], videoPreviews: [] } }
    const uploads = { artifacts: verification.artifacts.map(artifact => ({ id: artifact.id, assetId: `drive-${artifact.id}`, sha256: artifact.sha256 })) }
    const receipt = buildMasterReceipt(campaign, verification, uploads)
    expect(receipt.content.expectedRevision).toBe(5)
    expect(receipt.content.videoPreviews[0]?.production.subtitleAssetId).toBe('drive-master.subtitle')
    expect(receipt.content.videoPreviews[0]?.production.inputSourceRevision).toBe(2)
    expect(() => buildMasterReceipt(campaign, verification, { artifacts: [] })).toThrow('Drive')
    expect(() => buildMasterReceipt(campaign, verification, { artifacts: uploads.artifacts.map(item => ({ ...item, sha256: 'b'.repeat(64) })) })).toThrow('mismatched')
    expect(() => buildMasterReceipt({ ...campaign, content: { ...campaign.content, sourceRevision: 3 } }, verification, uploads)).toThrow('source changed')
  })
})
