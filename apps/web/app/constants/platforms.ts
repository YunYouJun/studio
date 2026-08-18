import type { PlatformId } from '@yunyoujun/studio-core'

export interface PlatformDistributionGuide {
  checklist: string
  role: string
  reuse: string
}

export type PlatformPreviewLayout = 'article' | 'feed' | 'release' | 'vertical'

export interface PlatformPreviewPreset {
  accent: string
  chromeLabel: string
  layout: PlatformPreviewLayout
  notice: string
}

export const PLATFORM_ICON_CLASSES: Record<PlatformId, string> = {
  bilibili: 'i-simple-icons-bilibili',
  douyin: 'i-simple-icons-tiktok',
  github_release: 'i-simple-icons-github',
  juejin: 'i-simple-icons-juejin',
  qzone: 'i-simple-icons-qzone',
  v2ex: 'i-simple-icons-v2ex',
  wechat_moments: 'i-simple-icons-wechat',
  wechat_official: 'i-simple-icons-wechat',
  weibo: 'i-simple-icons-sinaweibo',
  xiaohongshu: 'i-simple-icons-xiaohongshu',
  x: 'i-simple-icons-x',
}

export const PLATFORM_ICON_COLORS: Record<PlatformId, string> = {
  bilibili: '#fb7299',
  douyin: '#fe2c55',
  github_release: 'currentColor',
  juejin: '#1e80ff',
  qzone: '#f5b400',
  v2ex: '#778087',
  wechat_moments: '#07c160',
  wechat_official: '#07c160',
  weibo: '#ff8200',
  xiaohongshu: '#ff2442',
  x: 'currentColor',
}

export const PLATFORM_PACK_HINTS: Record<PlatformId, string> = {
  bilibili: '选择图文动态或视频投稿；动态按顺序绑定图片，视频准备完整简介、章节提示、封面与来源链接。',
  douyin: '准备首秒 Hook、短口播或镜头结构、精简 Caption、首帧文案与来源链接。',
  github_release: '准备版本事实、可验证产物、Agent Skill 安装步骤、升级提示与权威来源链接。',
  juejin: '准备技术问题导向的标题、实现路径、命令与代码示例、验证结果和项目链接。',
  qzone: '准备个人化中文说说、可独立理解的项目进展、有序图片或动图，以及直接项目入口。',
  v2ex: '准备真实的开发者复盘、当前可用能力、最小技术证据与具体反馈问题，避免通稿语气。',
  wechat_moments: '准备简短个人口吻、少量自然段与有序图片；弱化标签和通稿语气，保留可复制的项目入口。',
  wechat_official: '从博客 Markdown 读取同一份正文，准备文章标题、分节结构、项目入口与适合转发的摘要。',
  weibo: '准备中文短 Hook、可独立理解的单条正文、Demo 图或短动图、少量话题与直接链接。',
  xiaohongshu: '准备自然搜索标题、首图文案、分段笔记正文、有序图文或视频素材、话题与互动 CTA。',
  x: '准备精简构建记录或 Thread 提纲，并保留可直接访问的来源链接。',
}

export const PLATFORM_PREVIEW_PRESETS: Record<PlatformId, PlatformPreviewPreset> = {
  bilibili: { accent: '#fb7299', chromeLabel: '动态', layout: 'feed', notice: '图文动态与视频投稿的最终裁切、折叠和互动栏以客户端为准。' },
  douyin: { accent: '#25f4ee', chromeLabel: '作品预览', layout: 'vertical', notice: '仅检查竖版首屏层级；不模拟安全区、音乐、字幕和平台压缩。' },
  github_release: { accent: '#2f81f7', chromeLabel: 'Release', layout: 'release', notice: '仅模拟 Release 信息层级；版本、Tag 与产物必须回到 GitHub 核验。' },
  juejin: { accent: '#1e80ff', chromeLabel: '文章', layout: 'article', notice: '仅检查技术文章首屏与正文密度；Markdown 渲染以平台编辑器为准。' },
  qzone: { accent: '#f5b400', chromeLabel: '说说', layout: 'feed', notice: '仅模拟关系链动态；链接识别、图片裁切和可见范围以 QQ 空间为准。' },
  v2ex: { accent: '#778087', chromeLabel: '主题', layout: 'article', notice: '仅模拟主题首屏；节点、排版与回复区以 V2EX 实际页面为准。' },
  wechat_moments: { accent: '#07c160', chromeLabel: '朋友圈', layout: 'feed', notice: '仅模拟关系链首屏；链接、折叠和图片九宫格以微信客户端为准。' },
  wechat_official: { accent: '#07c160', chromeLabel: '公众号文章', layout: 'article', notice: '仅检查文章层级；字体、封面、摘要与分享卡片以公众号后台为准。' },
  weibo: { accent: '#ff8200', chromeLabel: '微博', layout: 'feed', notice: '仅模拟单条微博；正文展开、话题和媒体比例以客户端为准。' },
  xiaohongshu: { accent: '#ff2442', chromeLabel: '笔记', layout: 'feed', notice: '仅检查首图顺序、搜索标题和正文密度；裁切与标签以客户端为准。' },
  x: { accent: '#0f1419', chromeLabel: 'Post', layout: 'feed', notice: '仅模拟单帖信息密度；字符计数、链接卡片和媒体裁切以 X 为准。' },
}

export const PLATFORM_DISTRIBUTION_GUIDES: Record<PlatformId, PlatformDistributionGuide> = {
  bilibili: {
    checklist: '动态图序或横版视频、封面与来源链接均指向同一事实版本。',
    role: '图文动态预热与完整视频归档',
    reuse: '动态复用横版关键帧，视频复用主脚本、16:9 分镜和完整通稿。',
  },
  douyin: {
    checklist: '8–10 秒内出现 Skill 命令与三条接入路径，避开交互安全区。',
    role: '竖版钩子与快速视觉证明',
    reuse: '复用主旁白与节拍，只重排 9:16 镜头。',
  },
  github_release: {
    checklist: '只写已验证能力，包含安装、使用、Demo、文档和非官方声明。',
    role: '所有宣传内容的权威落地页',
    reuse: '从 Brief 和 README 提取事实，不复制社交叙事。',
  },
  juejin: {
    checklist: '前段先解决技术问题，给出命令、接入路径和验证结果。',
    role: '可选的技术长尾与搜索入口',
    reuse: '复用微信长文骨架，重写为技术教程。',
  },
  qzone: {
    checklist: '说说正文可独立理解，图片顺序、项目入口与事实版本一致。',
    role: '个人关系链中的轻量项目更新',
    reuse: '复用 B 站动态关键帧，正文改写为更自然的个人近况。',
  },
  v2ex: {
    checklist: '使用「分享创造」语境，说明做了什么并提出具体反馈问题。',
    role: '开发者早期反馈与真实讨论',
    reuse: '压缩个人故事，增加 Skill 使用证据。',
  },
  wechat_moments: {
    checklist: '首图能表达项目，正文简短自然，不依赖标签或外部上下文。',
    role: '熟人关系链中的项目近况分享',
    reuse: '复用动态首图与事实核心，压缩为少量自然段。',
  },
  wechat_official: {
    checklist: '时间线、AI 责任边界、Skill 用法和项目入口完整闭环。',
    role: '完整中文叙事与关系传播',
    reuse: '使用通稿母版，保留长文结构。',
  },
  weibo: {
    checklist: '单条可独立理解，配封面或短 Demo，不依赖长 Thread。',
    role: '低成本中文短讯与视觉扩散',
    reuse: '复用 X Hook 与小红书首图或 Demo GIF。',
  },
  xiaohongshu: {
    checklist: '首图、自然搜索标题、有序素材、分段正文和互动 CTA 齐全。',
    role: '视觉化故事与自然搜索触达',
    reuse: '复用微信事实，压缩为可扫描笔记。',
  },
  x: {
    checklist: '首帖给出定位、三条路径和命令，跟帖补边界与指南。',
    role: '面向目标受众的简洁首发与定位验证',
    reuse: '从 Brief 提炼单语事实链；中文受众默认使用中文。',
  },
}
