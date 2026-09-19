import type { CampaignReviewNote, PublicationReviewTask } from './production-types'
import type { Campaign } from './types'

/**
 * Derive 24-hour and seven-day review tasks from confirmed publication times.
 * @param campaign - Current campaign and recorded metric snapshots.
 * @param now - Clock used to classify pending tasks.
 * @returns Tasks in due-date order; no notifications are sent.
 */
export function getPublicationReviewTasks(campaign: Campaign, now = new Date()): PublicationReviewTask[] {
  return campaign.publications.flatMap((publication) => {
    if (publication.status !== 'published' || !publication.url || !publication.publishedAt)
      return []
    const publishedAt = Date.parse(publication.publishedAt)
    if (!Number.isFinite(publishedAt))
      return []
    return (['24h', '7d'] as const).map((window): PublicationReviewTask => {
      const dueAt = new Date(publishedAt + (window === '24h' ? 24 : 168) * 3600_000).toISOString()
      const measurement = campaign.measurements?.find(item => item.platform === publication.platform && item.publicationUrl === publication.url && item.window === window)
      return {
        dueAt,
        measurement,
        platform: publication.platform,
        publicationUrl: publication.url!,
        status: measurement ? 'recorded' : Date.parse(dueAt) <= now.getTime() ? 'due' : 'upcoming',
        window,
      }
    })
  }).sort((left, right) => left.dueAt.localeCompare(right.dueAt))
}

/**
 * Check whether a timecoded note still describes the current preview bytes.
 * @param campaign - Current content and immutable asset references.
 * @param note - Stored review note.
 * @returns Whether the note belongs to the current source and media.
 */
export function isReviewNoteCurrent(campaign: Campaign, note: CampaignReviewNote): boolean {
  const preview = campaign.content?.videoPreviews.find(item => item.id === note.previewId)
  return campaign.content?.sourceRevision === note.sourceRevision
    && preview?.assetId === note.assetId
    && campaign.assets.some(asset => asset.kind === 'video' && asset.assetId === note.assetId && asset.sha256?.toLowerCase() === note.sha256.toLowerCase())
}

/**
 * Export only platform identifiers and numeric observations for review.
 * @param campaign - Campaign containing measured publications.
 * @returns Markdown without private drafts, notes, asset IDs or credentials.
 */
export function createMeasurementReport(campaign: Campaign): string {
  const rows = getPublicationReviewTasks(campaign).filter(task => task.measurement).map((task) => {
    const item = task.measurement!
    return `| ${task.platform} | ${task.window} | ${item.observedAt} | ${item.views ?? '—'} | ${item.completionRate === undefined ? '—' : `${item.completionRate}%`} | ${item.favorites ?? '—'} | ${item.clicks ?? '—'} | ${item.productionMinutes ?? '—'} |`
  })
  return ['# 发布效果复盘候选', '', '人工采集；不同平台的统计口径需分别核对。审阅后再公开。', '', '| 平台 | 窗口 | 实际观测时间 | 播放 | 完播率 | 收藏 | 点击 | 制作分钟 |', '| --- | --- | --- | --- | --- | --- | --- | --- |', ...rows, ''].join('\n')
}
