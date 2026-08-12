import type { PlatformId } from '@yunyoujun/studio-core'

export const PLATFORM_ICON_CLASSES: Record<PlatformId, string> = {
  bilibili: 'i-simple-icons-bilibili',
  douyin: 'i-simple-icons-tiktok',
  wechat_official: 'i-simple-icons-wechat',
  xiaohongshu: 'i-simple-icons-xiaohongshu',
  x: 'i-simple-icons-x',
}

export const PLATFORM_PACK_HINTS: Record<PlatformId, string> = {
  bilibili: '准备解释型标题、完整简介、章节或演示提示、封面文案与来源链接。',
  douyin: '准备首秒 Hook、短口播或镜头结构、精简 Caption、首帧文案与来源链接。',
  wechat_official: '准备文章标题、导语、分节正文、项目与 Skill 使用入口，以及适合转发的摘要。',
  xiaohongshu: '准备自然搜索标题、首图文案、分段笔记正文、有序图文或视频素材、话题与互动 CTA。',
  x: '准备精简构建记录或 Thread 提纲，并保留可直接访问的来源链接。',
}
