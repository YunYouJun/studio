export interface TeleprompterSegment {
  id: string
  role: 'author' | 'xiaoyun'
  chapter: string
  title: string
  paragraphs: string[]
  hint: string
  cues?: string[]
  candidate?: boolean
}

export interface TeleprompterPreferences {
  font: number
  speed: number
  countdown: boolean
  mirror: boolean
}

export interface TeleprompterExport {
  sourceRevision: number
  sourceDocumentId: string
  sourceUrl: string
  counts: Record<'author' | 'xiaoyun', { spokenSha256: string }>
  segments: TeleprompterSegment[]
}
