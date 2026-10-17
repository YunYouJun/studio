export interface LocalRecordingExportSummary {
  id: string
  label: string
  sourceRevision: number
  sourceUrl: string
  counts: { author: number, xiaoyun: number, candidates: number }
  updatedAt: string
}

export interface LocalRecordingExportWarning {
  id?: string
  code: 'invalid_id' | 'invalid_export' | 'unavailable'
  message: string
}

export interface LocalRecordingExports {
  exports: LocalRecordingExportSummary[]
  warnings: LocalRecordingExportWarning[]
}
