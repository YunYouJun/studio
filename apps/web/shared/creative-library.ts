import type { CreativeFields } from './creative-library-types'

export const CREATIVE_STAGES = ['备选', '准备制作', '制作中', '已发布', '暂缓', '已归档'] as const
export const CREATIVE_FIELD_NAMES: Record<keyof CreativeFields, string> = {
  id: '业务ID',
  title: '名称',
  description: '创作说明',
  url: '文档或项目链接',
  projectId: '关联项目ID',
  stage: '创作阶段',
  targetDate: '计划日期',
  campaignId: 'Studio企划ID',
}

export function emptyCreativeFields(id: string): CreativeFields {
  return { id, title: '', description: '', url: '', projectId: '', stage: '备选', targetDate: '', campaignId: '' }
}
