export interface PublicationAdapterAvailability {
  browserHandoff: boolean
  configured: boolean
  detail: string
}

export interface PublicationAdapterSnapshot {
  bilibili?: PublicationAdapterAvailability
  x: PublicationAdapterAvailability
}

export interface PublicationDispatchApiResult {
  campaignRevision: number
  detail: string
  outcome: 'failed' | 'published' | 'unknown'
  receiptId: string
  url?: string
}

export interface PublicationBrowserHandoffAsset {
  assetId: string
  downloadUrl: string
  label: string
  sha256: string
}

export interface PublicationBrowserHandoffApiResult {
  assets: PublicationBrowserHandoffAsset[]
  attemptId: string
  campaignRevision: number
  detail: string
  outcome: 'handoff'
  postText: string
  receiptId: string
  title?: string
  tags?: string[]
  replyToContentId?: string
  targetUrl: string
}
