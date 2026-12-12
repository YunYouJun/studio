import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildMasterReceipt, verifyExports } from './export-receipt.mjs'
import {
  evaluateMediaQc,
  parseBlackDetect,
  parseSilenceDetect,
  parseVolumeDetect,
} from './media.mjs'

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

  it('parses ffmpeg volumedetect, silencedetect, and blackdetect diagnostics', () => {
    const sampleStderr = [
      '[Parsed_volumedetect_0 @ 0x1] mean_volume: -15.4 dB',
      '[Parsed_volumedetect_0 @ 0x1] max_volume: -0.0 dB',
      '[silencedetect @ 0x2] silence_start: 1.25',
      '[silencedetect @ 0x2] silence_end: 3.75 | silence_duration: 2.50',
      '[blackdetect @ 0x3] black_start:0 black_end:0.85 black_duration:0.85',
    ].join('\n')

    const volume = parseVolumeDetect(sampleStderr)
    const silences = parseSilenceDetect(sampleStderr)
    const blackFrames = parseBlackDetect(sampleStderr)

    expect(volume).toEqual({ meanVolumeDb: -15.4, maxVolumeDb: -0 })
    expect(silences).toEqual([{ startSec: 1.25, endSec: 3.75, durationSec: 2.5 }])
    expect(blackFrames).toEqual([{ startSec: 0, endSec: 0.85, durationSec: 0.85 }])

    const warned = evaluateMediaQc({ allowSilent: false, audioStreamCount: 1, volume, silences, blackFrames })
    expect(warned.status).toBe('warn')
    expect(warned.warnings).toHaveLength(3)

    const silentPass = evaluateMediaQc({
      allowSilent: true,
      audioStreamCount: 0,
      volume,
      silences,
      blackFrames: [],
    })
    expect(silentPass.status).toBe('pass')
    expect(silentPass.audio).toEqual({ skipped: true })
  })

  it('attaches optional QC findings and contact sheet path without changing default behavior', async () => {
    directory = await mkdtemp(join(tmpdir(), 'studio-video-qc-test-'))
    await writeFile(join(directory, 'video.mp4'), 'test media bytes')
    const request = {
      campaignId: 'test-qc',
      sourceRevision: 1,
      sourceHash: 'c'.repeat(64),
      engine: 'remotion',
      engineVersion: '4.0.0',
      projectRef: 'remotion:test',
      inputAssets: [],
      allowSilent: false,
      targets: [{ id: 'master', label: '母版', path: 'video.mp4', aspectRatio: '16:9', width: 1920, height: 1080, durationTargetMs: 10000 }],
    }
    const probe = () => ({ width: 1920, height: 1080, durationMs: 10000, audioStreamCount: 1 })
    const inspector = vi.fn(() => ({
      status: 'pass',
      warnings: [],
      audio: { meanVolumeDb: -16.2, maxVolumeDb: -1.4, silenceCount: 0, silences: [] },
      blackFrames: [],
      contactSheetPath: join(directory, 'sheets', 'master-contact-sheet.png'),
    }))

    const plain = await verifyExports(request, directory, probe, { qcInspector: inspector })
    expect(inspector).not.toHaveBeenCalled()
    expect(plain.artifacts[0]?.qc).toBeUndefined()

    const checked = await verifyExports(request, directory, probe, {
      qc: true,
      qcInspector: inspector,
      contactSheetDir: join(directory, 'sheets'),
    })
    expect(inspector).toHaveBeenCalledTimes(1)
    expect(checked.artifacts[0]?.qc?.status).toBe('pass')
    expect(checked.artifacts[0]?.qc?.contactSheetPath).toContain('master-contact-sheet.png')
  })
})
