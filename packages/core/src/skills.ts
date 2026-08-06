import type { SkillRecipe } from './types'

export const skillRecipes: SkillRecipe[] = [
  {
    id: 'prepare-demo',
    title: '准备项目演示',
    description: '读取项目与目标平台，生成叙事角度、分镜、镜头清单和录制检查项。',
    trigger: '内容项目进入「选题」后',
    inputs: ['项目链接', '目标受众', '视频时长'],
    outputs: ['口播提纲', '分镜清单', '录制检查项'],
    availability: 'ready',
  },
  {
    id: 'capture-and-store',
    title: '录制并归档素材',
    description: '调用录制能力完成指定镜头，把成片交给 Drive，并仅向 Studio 返回资产引用。',
    trigger: '分镜已经确认后',
    inputs: ['分镜清单', '录制目标', 'Drive 目录'],
    outputs: ['Drive 资产 ID', '时长与分辨率', '执行回执'],
    availability: 'planned',
  },
  {
    id: 'prepare-platform-pack',
    title: '生成多平台发布包',
    description: '基于同一份事实素材，为不同平台生成标题、正文、标签、封面文案与发布检查项。',
    trigger: '主视频或图文素材归档后',
    inputs: ['内容项目', '资产引用', '目标平台'],
    outputs: ['平台文案', '封面方案', '发布检查项'],
    availability: 'ready',
  },
  {
    id: 'generate-platform-covers',
    title: '生成多平台封面',
    description: '调用 Everything Generator 的固定模板渲染与审计能力，上传平台封面，并向 Studio 返回带 SHA-256 的版本化回执。',
    trigger: '各平台发布包已经准备、尚未人工批准时',
    inputs: ['Campaign revision', '平台封面文案', '背景素材引用'],
    outputs: ['封面项目引用', '平台封面资产与哈希', '审计报告与导入回执'],
    availability: 'ready',
  },
  {
    id: 'record-publication',
    title: '登记发布结果',
    description: '保存发布链接与时间，安排 24 小时和 7 天后的指标采集与复盘提醒。',
    trigger: '人工确认平台发布完成后',
    inputs: ['平台', '发布链接', '发布时间'],
    outputs: ['发布记录', '指标采集计划', '公开复盘草稿'],
    availability: 'ready',
  },
]
