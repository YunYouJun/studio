import type { Campaign, CampaignStage } from './types'
import { CAMPAIGN_EXECUTION_STAGES } from './constants'

export const demoCampaigns: Campaign[] = [
  {
    id: 'smap-launch',
    title: 'SMap：把项目关系画成星图',
    summary: '用一次可视化漫游演示项目关系与探索感。',
    projectUrl: 'https://github.com/YunYouJun/smap',
    stage: 'prepared',
    targetPlatforms: ['bilibili', 'douyin', 'x'],
    assets: [
      { assetId: 'drive_smap_storyboard', kind: 'image', label: '分镜草图', provider: 'drive' },
    ],
    publications: [
      { platform: 'bilibili', status: 'planned' },
      { platform: 'douyin', status: 'planned' },
      { platform: 'x', status: 'planned' },
    ],
    nextAction: '按 45 秒分镜录制一次无旁白演示',
    createdAt: '2026-08-02T21:19:23+08:00',
    revision: 1,
    updatedAt: '2026-08-02T21:19:23+08:00',
  },
  {
    id: 'repoeye-intro',
    title: 'RepoEye：开源项目风险雷达',
    summary: '先解释它帮开发者回答什么问题，再展示一次仓库扫描。',
    projectUrl: 'https://github.com/YunYouJun/repoeye',
    stage: 'draft',
    targetPlatforms: ['bilibili', 'x'],
    assets: [],
    publications: [
      { platform: 'bilibili', status: 'planned' },
      { platform: 'x', status: 'planned' },
    ],
    nextAction: '确定一个真实仓库案例并生成口播提纲',
    createdAt: '2026-08-02T15:58:49+08:00',
    revision: 1,
    updatedAt: '2026-08-02T15:58:49+08:00',
  },
  {
    id: 'everything-generator-demo',
    title: '万物生成器：一次生成实验',
    summary: '保留生成过程里的偶然性，把结果和开发决策一起讲清楚。',
    projectUrl: 'https://github.com/YunYouJun/everything-generator',
    stage: 'recorded',
    targetPlatforms: ['bilibili', 'douyin'],
    assets: [
      { assetId: 'drive_dao_demo_v1', kind: 'video', label: '演示录屏 v1', provider: 'drive' },
      { assetId: 'drive_dao_cover_v1', kind: 'cover', label: '封面草稿 v1', provider: 'drive' },
    ],
    publications: [
      { platform: 'bilibili', status: 'ready' },
      { platform: 'douyin', status: 'ready' },
    ],
    nextAction: '生成 B 站与抖音发布包并逐项确认',
    createdAt: '2026-08-02T17:44:50+08:00',
    revision: 1,
    updatedAt: '2026-08-02T17:44:50+08:00',
  },
]

export function getCampaignProgress(stage: CampaignStage): number {
  const stageIndex = CAMPAIGN_EXECUTION_STAGES.indexOf(stage)
  if (stageIndex === -1)
    return stage === 'archived' ? 100 : 0
  return Math.round(((stageIndex + 1) / CAMPAIGN_EXECUTION_STAGES.length) * 100)
}
