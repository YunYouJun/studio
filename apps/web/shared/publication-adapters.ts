export interface PublicationAdapterAvailability {
  configured: boolean
  detail: string
}

export interface PublicationAdapterSnapshot {
  x: PublicationAdapterAvailability
}

export interface PublicationDispatchApiResult {
  campaignRevision: number
  detail: string
  outcome: 'failed' | 'published' | 'unknown'
  receiptId: string
  url?: string
}
