export type CreativeKind = 'projects' | 'topics'
export type CreativeStage = '备选' | '准备制作' | '制作中' | '已发布' | '暂缓' | '已归档'

export interface CreativeFields {
  id: string
  title: string
  description: string
  url: string
  projectId: string
  stage: CreativeStage
  targetDate: string
  campaignId: string
}

export interface CreativeRecord extends CreativeFields {
  recordId: string
  version: string
}

export interface CreativeSnapshot {
  configured: boolean
  writable: boolean
  fetchedAt: string | null
  stale: boolean
  message: string
  projects: CreativeRecord[]
  topics: CreativeRecord[]
}

export interface CreativeSaveInput {
  kind: CreativeKind
  fields: CreativeFields
  recordId?: string
  expectedVersion?: string
}
