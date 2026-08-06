import type { CampaignStage, PlatformId, PublicationStatus } from './types'

export const CAMPAIGN_STAGES: CampaignStage[] = [
  'draft',
  'prepared',
  'recorded',
  'published',
  'measuring',
]

export const CAMPAIGN_STAGE_LABELS: Record<CampaignStage, string> = {
  draft: '选题',
  prepared: '已准备',
  recorded: '已录制',
  published: '已发布',
  measuring: '复盘中',
}

export const PLATFORM_LABELS: Record<PlatformId, string> = {
  bilibili: '哔哩哔哩',
  douyin: '抖音',
  x: 'X',
}

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  approved: '已批准',
  failed: '需要处理',
  planned: '待准备',
  published: '已登记',
  publishing: '发布中',
  ready: '待审批',
}
