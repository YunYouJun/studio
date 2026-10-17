export interface RecordingEntry {
  id: string
  title: string
  description: string
  sourceLabel: string
  href: string
  kind: 'campaign' | 'draft' | 'readthrough'
  updatedAt: string
}
