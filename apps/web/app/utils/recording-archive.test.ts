import type { Campaign } from '@yunyoujun/studio-core'
import type { CapturedRecording } from '../../shared/recording-capture-types'
import { describe, expect, it } from 'vitest'
import { createCampaignContentSource } from '../../server/utils/studio-factories'
import { createCapturedRecordingReceipt, isRecordingArchived, recordingArchiveBlocker } from './recording-archive'

function fixture() {
  const content = createCampaignContentSource({
    brief: { label: 'Brief', markdown: 'Brief' },
    script: { label: 'Script', markdown: 'Hello', artifactRef: 'git:campaigns/test/script.md' },
    storyboard: { label: 'Storyboard', markdown: 'Storyboard' },
    variants: [],
    videoPreviews: [],
  }, 3)
  const campaign: Campaign = {
    id: 'test',
    title: 'Test',
    summary: 'Test',
    projectUrl: 'https://example.com',
    createdAt: '2026-10-07T00:00:00.000Z',
    updatedAt: '2026-10-07T00:00:00.000Z',
    revision: 7,
    stage: 'prepared',
    nextAction: 'Record',
    assets: [],
    publications: [],
    targetPlatforms: [],
    content,
  }
  const recording: CapturedRecording = {
    id: 'take-1',
    blob: new Blob(['audio'], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    durationMs: 3000.4,
    deviceLabel: 'Microphone',
    recordedAt: '2026-10-07T00:00:00.000Z',
    source: { campaignId: campaign.id, label: 'Script', role: 'author', revision: 3, contentHash: content.script.contentHash, artifactRef: content.script.artifactRef, segmentId: 'author-0', segmentTitle: '开场', takeNumber: 2 },
  }
  const upload = { id: 'upload-1', assetId: 'asset-1', sha256: 'a'.repeat(64) }
  return { campaign, recording, upload }
}

describe('captured recording archive', () => {
  it('uses the frozen script revision, segment and take identity rather than the control revision', () => {
    const { campaign, recording, upload } = fixture()
    const receipt = createCapturedRecordingReceipt(recording, campaign, upload)
    expect(receipt.sourceRevision).toBe(3)
    expect(receipt.takeId).toBe('narration-take-1')
    expect(receipt.captureSource).toMatchObject({ segmentId: 'author-0', segmentTitle: '开场', takeNumber: 2, contentHash: recording.source.contentHash })
    expect(receipt.durationMs).toBe(3000)
    expect(receipt.status).toBe('captured')
    expect(receipt.original.sha256).toBe(upload.sha256)
  })

  it('rejects a device test before creating a formal recording receipt', () => {
    const { campaign, recording, upload } = fixture()
    recording.source.purpose = 'test'
    expect(recordingArchiveBlocker(recording, campaign)).toContain('设备试录')
    expect(() => createCapturedRecordingReceipt(recording, campaign, upload)).toThrow('不能直接归档')
  })

  it.each(['revision', 'contentHash', 'artifactRef'] as const)('rejects changed script %s before associating a take', (field) => {
    const { campaign, recording, upload } = fixture()
    if (field === 'revision')
      recording.source.revision = 2
    else
      recording.source[field] = 'old-script'
    expect(() => createCapturedRecordingReceipt(recording, campaign, upload)).toThrow('制作稿不同')
  })

  it('does not archive another campaign, role, or a legacy recording with missing segment provenance', () => {
    const { campaign, recording } = fixture()
    expect(recordingArchiveBlocker({ ...recording, source: { ...recording.source, campaignId: 'other' } }, campaign)).toContain('未绑定')
    expect(recordingArchiveBlocker({ ...recording, source: { ...recording.source, role: 'xiaoyun' } }, campaign)).toContain('未绑定')
    expect(recordingArchiveBlocker({ ...recording, source: { ...recording.source, segmentId: undefined } }, campaign)).toContain('缺少')
  })

  it('retains the recovery warning and recognizes a successful import after a lost response', () => {
    const { campaign, recording, upload } = fixture()
    recording.recovered = true
    const receipt = createCapturedRecordingReceipt(recording, campaign, upload)
    expect(receipt.captureSource?.recovered).toBe(true)
    expect(receipt.warnings.join()).toContain('中断')
    campaign.recording = { selectedByRole: {}, takes: [{
      id: receipt.takeId,
      sourceRevision: receipt.sourceRevision,
      captureSource: receipt.captureSource,
      durationMs: receipt.durationMs,
      importedAt: recording.recordedAt,
      originalAssetId: upload.assetId,
      operations: [],
      quality: {},
      role: 'narration',
      status: 'captured',
      warnings: [],
    }] }
    campaign.assets = [receipt.original]
    expect(isRecordingArchived(recording, campaign, upload.sha256)).toBe(true)
    expect(isRecordingArchived(recording, campaign, 'b'.repeat(64))).toBe(false)
    expect(recordingArchiveBlocker(recording, campaign, 'b'.repeat(64))).toContain('不同的原件')
    expect(isRecordingArchived({ ...recording, source: { ...recording.source, takeNumber: 9 } }, campaign, upload.sha256)).toBe(false)
    expect(isRecordingArchived({ ...recording, source: { ...recording.source, contentHash: 'b'.repeat(64) } }, campaign, upload.sha256)).toBe(false)
    expect(isRecordingArchived({ ...recording, source: { ...recording.source, purpose: 'test' } }, campaign, upload.sha256)).toBe(false)
  })
})
