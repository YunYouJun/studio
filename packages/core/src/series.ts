import type { Campaign, ContentSeries } from './types'

export const defaultContentSeries: ContentSeries[] = [
  {
    createdAt: '2026-08-10T00:00:00+08:00',
    defaultPlatforms: ['bilibili', 'douyin'],
    id: 'xiaoyun-dream-workshop',
    nextAction: '选择第一期项目，确认核心演示路径与 60–90 秒叙事角度',
    revision: 1,
    status: 'active',
    summary: '专门介绍 YunYouJun 开发的整活、好玩且可实际体验的小工具站点。',
    tagline: '把奇怪的想法，做成好玩的网站',
    title: '小云梦工坊',
    updatedAt: '2026-08-10T00:00:00+08:00',
  },
]

export function getSeriesCampaigns(campaigns: Campaign[], seriesId: string): Campaign[] {
  return campaigns
    .filter(campaign => campaign.series?.seriesId === seriesId)
    .sort((left, right) => {
      const leftEpisode = left.series?.episodeNumber ?? Number.MAX_SAFE_INTEGER
      const rightEpisode = right.series?.episodeNumber ?? Number.MAX_SAFE_INTEGER
      return leftEpisode - rightEpisode || left.createdAt.localeCompare(right.createdAt)
    })
}

export function getNextSeriesEpisodeNumber(campaigns: Campaign[], seriesId: string): number {
  return getSeriesCampaigns(campaigns, seriesId).reduce((highest, campaign) => {
    return Math.max(highest, campaign.series?.episodeNumber ?? 0)
  }, 0) + 1
}
