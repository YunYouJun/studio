import { describe, expect, it } from 'vitest'
import { recordingTakeReceiptSchema } from '../../apps/web/server/utils/studio-schemas'
import { buildRecordingImportPayload, buildRecordingTakeReceipt } from './build-receipt.mjs'
import { validateRecordingRequest } from './request.mjs'

function processingDraft(overrides = {}) {
  return {
    campaignId: 'ak-ui-launch',
    durationMs: 4200,
    kind: 'recording-take-processing-draft',
    operations: ['denoise', 'normalize'],
    original: {
      kind: 'audio',
      label: 'narration take-01 original',
      localPath: '/private/take-01.wav',
      mimeType: 'audio/wav',
      purpose: 'original',
      sha256: 'a'.repeat(64),
      sizeBytes: 1024,
    },
    processed: {
      kind: 'audio',
      label: 'narration take-01 processed',
      localPath: '/private/take-01.processed.wav',
      mimeType: 'audio/wav',
      purpose: 'processed',
      sha256: 'b'.repeat(64),
      sizeBytes: 2048,
    },
    processor: {
      id: 'media-use',
      receipt: `media-use:sha256:${'c'.repeat(64)}`,
      version: 'recording-take-v1',
    },
    profile: 'narration-clean',
    quality: {
      channels: 1,
      integratedLufs: -16.1,
      sampleRateHz: 48000,
      truePeakDbtp: -2.2,
    },
    role: 'narration',
    schemaVersion: 1,
    sourceRevision: 3,
    status: 'ready',
    takeId: 'take-01',
    uploadHandoff: {
      items: [],
      kind: 'drive-upload-handoff',
      schemaVersion: 1,
      state: 'awaiting-drive-asset-ids',
    },
    warnings: [],
    ...overrides,
  }
}

describe('recording request and receipt', () => {
  it('normalizes a bounded narration processing request', () => {
    expect(validateRecordingRequest({
      campaignId: 'ak-ui-launch',
      input: '../capture/take-01.wav',
      profile: 'narration-clean',
      role: 'narration',
      schemaVersion: 1,
      sourceRevision: 3,
      takeId: 'take-01',
      trim: { endMs: 4200 },
    })).toEqual({
      campaignId: 'ak-ui-launch',
      input: '../capture/take-01.wav',
      label: 'narration take-01',
      language: 'zh',
      profile: 'narration-clean',
      role: 'narration',
      schemaVersion: 1,
      sourceRevision: 3,
      takeId: 'take-01',
      transcribe: false,
      trim: { endMs: 4200, startMs: 0 },
    })
  })

  it('rejects profiles that could silently change the media role', () => {
    expect(() => validateRecordingRequest({
      campaignId: 'ak-ui-launch',
      input: 'take-01.mp4',
      profile: 'screen-proxy',
      role: 'camera',
      schemaVersion: 1,
      sourceRevision: 3,
      takeId: 'take-01',
    })).toThrow('screen-proxy is only valid for screen')

    expect(() => validateRecordingRequest({
      campaignId: 'ak-ui-launch',
      input: 'take-01.wav',
      profile: 'inspect-only',
      role: 'narration',
      schemaVersion: 1,
      sourceRevision: 3,
      takeId: 'take-01',
      trim: { endMs: 4200 },
    })).toThrow('request.trim is not valid with inspect-only')
  })

  it('builds a directly POSTable Studio import payload from Drive IDs', () => {
    const draft = processingDraft()
    const payload = buildRecordingImportPayload(draft, {
      originalAssetId: 'drive-original-take-01',
      processedAssetId: 'drive-processed-take-01',
    })

    expect(payload).toMatchObject({
      expectedRevision: 3,
      receipt: {
        campaignId: 'ak-ui-launch',
        kind: 'recording-take',
        original: {
          assetId: 'drive-original-take-01',
          provider: 'drive',
          sha256: 'a'.repeat(64),
        },
        processed: {
          assetId: 'drive-processed-take-01',
          provider: 'drive',
          sha256: 'b'.repeat(64),
        },
        status: 'ready',
      },
    })
    expect(recordingTakeReceiptSchema.parse(payload.receipt)).toEqual(payload.receipt)
  })

  it('requires Drive references for every generated derivative', () => {
    expect(() => buildRecordingTakeReceipt(processingDraft(), {
      originalAssetId: 'drive-original-take-01',
    })).toThrow('processedAssetId is required')

    expect(() => buildRecordingTakeReceipt(processingDraft({
      operations: ['transcribe'],
      processed: undefined,
      transcript: {
        kind: 'text',
        label: 'take transcript',
        localPath: '/private/take.srt',
        mimeType: 'application/x-subrip',
        purpose: 'transcript',
        sha256: 'd'.repeat(64),
        sizeBytes: 512,
      },
    }), {
      originalAssetId: 'drive-original-take-01',
    })).toThrow('transcriptRef is required')
  })
})
