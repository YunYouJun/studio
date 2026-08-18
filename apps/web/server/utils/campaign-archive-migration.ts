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
    drafts: CampaignDraftRecord[]
    receipts: StudioReceipt[]
  }
  campaignCleanupIds: string[]
  deletionCandidateReceiptIds: string[]
  drafts: CampaignDraftRecord[]
  summary: {
    campaignCount: number
    deletionCandidateReceiptCount: number
    draftCount: number
    draftUpdateCount: number
    retainedReceiptCount: number
  }
}

export function createCampaignArchiveMigrationPlan(
  campaigns: Campaign[],
  receipts: StudioReceipt[],
  existingDrafts: CampaignDraftRecord[] = [],
): CampaignArchiveMigrationPlan {
  const campaignIds = new Set(campaigns.map(campaign => campaign.id))
  if (campaignIds.size !== campaigns.length)
    throw new Error('Migration input contains duplicate Campaign IDs')

  const existingDraftByCampaign = new Map<string, CampaignDraftRecord>()
  for (const draft of existingDrafts) {
    if (!campaignIds.has(draft.campaignId))
      throw new Error(`Migration input contains a draft for an unknown Campaign: ${draft.campaignId}`)
    if (existingDraftByCampaign.has(draft.campaignId))
      throw new Error(`Migration input contains duplicate drafts for Campaign ${draft.campaignId}`)
    existingDraftByCampaign.set(draft.campaignId, draft)
  }

  let draftUpdateCount = 0
  const drafts = campaigns.map<CampaignDraftRecord>((campaign) => {
    const existing = existingDraftByCampaign.get(campaign.id)
    const hasLegacyAssets = Object.hasOwn(campaign, 'assets')
    const hasLegacyContent = Object.hasOwn(campaign, 'content')
    const hasLegacyPublications = Object.hasOwn(campaign, 'publications')
    const hasLegacyDraftFields = hasLegacyAssets || hasLegacyContent || hasLegacyPublications
    if (!hasLegacyDraftFields) {
      if (!existing)
        throw new Error(`Migration input is missing both legacy fields and a draft for Campaign ${campaign.id}`)
      return structuredClone(existing)
    }
    const draftContent = {
      assets: hasLegacyAssets ? structuredClone(campaign.assets) : structuredClone(existing?.assets ?? []),
      campaignId: campaign.id,
      handoffs: existing?.handoffs ? structuredClone(existing.handoffs) : [],
      publications: hasLegacyPublications ? structuredClone(campaign.publications) : structuredClone(existing?.publications ?? []),
      ...(hasLegacyContent
        ? (campaign.content ? { source: structuredClone(campaign.content) } : {})
        : (existing?.source ? { source: structuredClone(existing.source) } : {})),
    }
    const existingContent = existing && {
      assets: existing.assets,
      campaignId: existing.campaignId,
      handoffs: existing.handoffs,
      publications: existing.publications,
      ...(existing.source ? { source: existing.source } : {}),
    }
    if (existing && JSON.stringify(existingContent) === JSON.stringify(draftContent))
      return structuredClone(existing)
    draftUpdateCount += 1
    return {
      ...draftContent,
      draftRevision: (existing?.draftRevision ?? 0) + 1,
      updatedAt: campaign.updatedAt,
    }
  })
  const deletionCandidates = receipts.filter(receipt => DISCARDABLE_RECEIPT_KINDS.has(receipt.kind))
  const retainedReceipts = receipts.filter(receipt => !DISCARDABLE_RECEIPT_KINDS.has(receipt.kind))

  return {
    backup: {
      campaigns: structuredClone(campaigns),
      drafts: structuredClone(existingDrafts),
      receipts: structuredClone(receipts),
    },
    campaignCleanupIds: campaigns
      .filter(campaign => ['assets', 'content', 'publications'].some(field => Object.hasOwn(campaign, field)))
      .map(campaign => campaign.id)
      .sort(),
    deletionCandidateReceiptIds: deletionCandidates.map(receipt => receipt.id).sort(),
    drafts,
    summary: {
      campaignCount: campaigns.length,
      deletionCandidateReceiptCount: deletionCandidates.length,
      draftCount: drafts.length,
      draftUpdateCount,
      retainedReceiptCount: retainedReceipts.length,
    },
  }
}
