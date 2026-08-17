import type { PublicationMarkdownSource } from '@yunyoujun/studio-core'

export interface BlogMarkdownImport {
  artifactRef: string
  body: string
  editorUrl: string
  source: PublicationMarkdownSource
  summary: string
  tags: string[]
  title: string
  warnings: string[]
}

export interface BlogMarkdownImportRequest {
  branch: 'valaxy'
  path: string
  repository: 'YunYouJun/yunyoujun.github.io'
}
