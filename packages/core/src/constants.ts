import type { CampaignStage, PlatformId } from './types'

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
