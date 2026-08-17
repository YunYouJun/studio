import type {
  Campaign,
  CampaignDraftRecord,
  StudioReceipt,
} from '@yunyoujun/studio-core'

const DISCARDABLE_RECEIPT_KINDS = new Set<StudioReceipt['kind']>([
  'campaign_updated',
  'notification',
  'publication_pack_prepared',
])

export interface CampaignArchiveMigrationPlan {
  backup: {
    campaigns: Campaign[]
    receipts: StudioReceipt[]
  }
  deletionCandidateReceiptIds: string[]
  drafts: CampaignDraftRecord[]
  summary: {
    campaignCount: number
    deletionCandidateReceiptCount: number
    draftCount: number
    retainedReceiptCount: number
  }
}

export function createCampaignArchiveMigrationPlan(
  campaigns: Campaign[],
  receipts: StudioReceipt[],
): CampaignArchiveMigrationPlan {
  const campaignIds = new Set(campaigns.map(campaign => campaign.id))
  if (campaignIds.size !== campaigns.length)
    throw new Error('Migration input contains duplicate Campaign IDs')

  const drafts = campaigns.map<CampaignDraftRecord>(campaign => ({
    assets: structuredClone(campaign.assets),
    campaignId: campaign.id,
    draftRevision: 1,
    handoffs: [],
    publications: campaign.publications.map(publication => ({
      ...(publication.pack ? { pack: structuredClone(publication.pack) } : {}),
      platform: publication.platform,
    })),
    ...(campaign.content ? { source: structuredClone(campaign.content) } : {}),
    updatedAt: campaign.updatedAt,
  }))
  const deletionCandidates = receipts.filter(receipt => DISCARDABLE_RECEIPT_KINDS.has(receipt.kind))
  const retainedReceipts = receipts.filter(receipt => !DISCARDABLE_RECEIPT_KINDS.has(receipt.kind))

  return {
    backup: {
      campaigns: structuredClone(campaigns),
      receipts: structuredClone(receipts),
    },
    deletionCandidateReceiptIds: deletionCandidates.map(receipt => receipt.id).sort(),
    drafts,
    summary: {
      campaignCount: campaigns.length,
      deletionCandidateReceiptCount: deletionCandidates.length,
      draftCount: drafts.length,
      retainedReceiptCount: retainedReceipts.length,
    },
  }
}
