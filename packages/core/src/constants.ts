import type { CampaignStage, PlatformId, PublicationStatus } from './types'

export const CAMPAIGN_STAGES: CampaignStage[] = [
  'candidate',
  'queued',
  'draft',
  'prepared',
  'recorded',
  'published',
  'measuring',
]

export const CAMPAIGN_EXECUTION_STAGES: CampaignStage[] = [
  'draft',
  'prepared',
  'recorded',
  'published',
  'measuring',
]

export const CAMPAIGN_PLANNING_QUEUE_SOFT_LIMIT = 5

export const CAMPAIGN_STAGE_LABELS: Record<CampaignStage, string> = {
  archived: '已归档',
  candidate: '候选',
  draft: '选题',
  prepared: '已准备',
  queued: '近期队列',
  recorded: '已录制',
  published: '已发布',
  measuring: '复盘中',
}

export const PLATFORM_IDS = [
  'bilibili',
  'douyin',
  'github_release',
  'juejin',
  'qzone',
  'v2ex',
  'wechat_moments',
  'wechat_official',
  'weibo',
  'xiaohongshu',
  'x',
] as const

export const PUBLICATION_FORMATS = ['dynamic', 'note', 'video', 'video-note'] as const

export const RECEIPT_ARTIFACT_KINDS = ['audit', 'copy', 'manifest', 'media'] as const

export const RECEIPT_STATUSES = ['failed', 'requires_action', 'succeeded'] as const

export const PLATFORM_LABELS: Record<(typeof PLATFORM_IDS)[number], string> = {
  bilibili: '哔哩哔哩',
  douyin: '抖音',
  github_release: 'GitHub Release',
  juejin: '掘金',
  qzone: 'QQ 空间',
  v2ex: 'V2EX',
  wechat_moments: '微信朋友圈',
  wechat_official: '微信公众号',
  weibo: '微博',
  xiaohongshu: '小红书',
  x: 'X',
}

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  scheduled: '历史排期',
  approved: '已批准',
  failed: '需要处理',
  planned: '待准备',
  published: '已登记',
  publishing: '发布中',
  ready: '待审批',
}

export interface PlatformPublishingWindowUtc8 {
  daysOfWeek?: readonly number[]
  endMinute: number
  startMinute: number
}

export const PLATFORM_DEFAULT_PUBLISHING_WINDOWS_UTC8: Record<PlatformId, PlatformPublishingWindowUtc8> = {
  bilibili: { endMinute: 18 * 60 + 30, startMinute: 17 * 60 + 30 },
  douyin: { endMinute: 20 * 60, startMinute: 18 * 60 },
  github_release: { endMinute: 22 * 60, startMinute: 9 * 60 },
  juejin: { endMinute: 22 * 60, startMinute: 9 * 60 },
  qzone: { endMinute: 22 * 60, startMinute: 9 * 60 },
  v2ex: { endMinute: 22 * 60, startMinute: 9 * 60 },
  wechat_moments: { endMinute: 22 * 60, startMinute: 9 * 60 },
  wechat_official: { endMinute: 22 * 60, startMinute: 9 * 60 },
  weibo: { endMinute: 22 * 60, startMinute: 9 * 60 },
  x: { daysOfWeek: [2, 3, 4], endMinute: 22 * 60, startMinute: 20 * 60 },
  xiaohongshu: { endMinute: 21 * 60 + 30, startMinute: 20 * 60 },
}
