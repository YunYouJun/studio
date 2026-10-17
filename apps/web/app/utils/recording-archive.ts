import type { Campaign, RecordingTakeReceipt } from '@yunyoujun/studio-core'
import type { StudioDriveVerifiedUpload } from '../../shared/drive-upload'
import type { CapturedRecording } from '../../shared/recording-capture-types'
import { getCampaignSourceRevision } from '@yunyoujun/studio-core'

export function recordingTakeId(recording: CapturedRecording): string {
  return `narration-${recording.id}`
}

export function recordingArchiveBlocker(recording: CapturedRecording, campaign: Campaign, audioSha256?: string): string {
  const source = recording.source
  const script = campaign.content?.script
  if (source.purpose === 'test')
    return '这是设备试录，不能直接归档为本期正式 Take。请试听检查后另行开始录音。'
  if (source.campaignId !== campaign.id || source.role !== 'author')
    return '这份录音未绑定本期真人口播，请保留原件并核对来源。'
  if (!source.artifactRef || !source.segmentId || !source.segmentTitle || !Number.isInteger(source.takeNumber) || (source.takeNumber ?? 0) < 1)
    return '这份录音缺少段落或来源记录，请下载原件后核对归档。'
  if (!script || source.revision !== getCampaignSourceRevision(campaign) || source.revision !== script.sourceRevision
    || source.contentHash !== script.contentHash || source.artifactRef !== script.artifactRef) {
    return '录音使用的稿件与本期当前制作稿不同。请先核对版本，原件仍可下载。'
  }
  if (!recording.blob.size || !Number.isFinite(recording.durationMs) || recording.durationMs < 1 || recording.durationMs > 86_400_000)
    return '录音为空或时长无效，请试听并下载检查。'
  if (audioSha256 && campaign.recording?.takes.some(item => item.id === recordingTakeId(recording)) && !isRecordingArchived(recording, campaign, audioSha256))
    return '这一遍录音已归档过不同的原件。请下载当前片段单独核对，不能覆盖已归档的录音。'
  return ''
}

export function isRecordingArchived(recording: CapturedRecording, campaign: Campaign, audioSha256: string): boolean {
  if (recording.source.purpose === 'test')
    return false
  const take = campaign.recording?.takes.find(item => item.id === recordingTakeId(recording))
  const original = campaign.assets.find(item => item.assetId === take?.originalAssetId)
  const saved = take?.captureSource
  const source = recording.source
  return !!saved && !!audioSha256 && original?.sha256?.toLowerCase() === audioSha256.toLowerCase() && take?.sourceRevision === source.revision
    && saved.artifactRef === source.artifactRef && saved.contentHash === source.contentHash
    && saved.segmentId === source.segmentId && saved.segmentTitle === source.segmentTitle
    && saved.takeNumber === source.takeNumber && saved.recordedAt === recording.recordedAt
    && !!saved.recovered === !!recording.recovered
}

export function createCapturedRecordingReceipt(recording: CapturedRecording, campaign: Campaign, upload: StudioDriveVerifiedUpload): RecordingTakeReceipt {
  const blocker = recordingArchiveBlocker(recording, campaign, upload.sha256)
  if (blocker)
    throw new Error(blocker)
  const source = recording.source
  return {
    schemaVersion: 1,
    kind: 'recording-take',
    campaignId: campaign.id,
    sourceRevision: source.revision as number,
    takeId: recordingTakeId(recording),
    role: 'narration',
    status: 'captured',
    durationMs: Math.round(recording.durationMs),
    original: {
      assetId: upload.assetId,
      provider: 'drive',
      kind: 'audio',
      label: `${source.segmentTitle} · 第 ${source.takeNumber} 遍`.slice(0, 120),
      sha256: upload.sha256,
    },
    captureSource: {
      artifactRef: source.artifactRef!,
      contentHash: source.contentHash,
      segmentId: source.segmentId!,
      segmentTitle: source.segmentTitle!,
      takeNumber: source.takeNumber!,
      recordedAt: recording.recordedAt,
      ...(recording.recovered ? { recovered: true } : {}),
    },
    operations: [],
    quality: {},
    warnings: [
      '浏览器录制原件；尚未检查响度、削波或执行降噪。',
      ...(recording.recovered ? ['从中断录音恢复，已人工试听；可能缺少结束前尚未保存的片段。'] : []),
    ],
  }
}
