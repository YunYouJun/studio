import type {
  Campaign,
  CampaignArchiveDeliverableRecord,
  CampaignContentRef,
  CampaignControlRecord,
  CampaignShareHandoffDraft,
  CampaignWorkspace,
} from '@yunyoujun/studio-core'
import {
  createCampaignControlRecord,
  createCampaignWorkspace,
} from '@yunyoujun/studio-core'
import { createCampaignArchivePlan } from './campaign-archive'
import { campaignControlRecordSchema, campaignSchema, campaignWorkspaceSchema } from './studio-schemas'

export interface LegacyCampaignDraft {
  assets: Campaign['assets']
  campaignId: string
  draftRevision?: number
  handoffs: CampaignShareHandoffDraft[]
  publications: Campaign['publications']
  source?: Campaign['content']
  updatedAt: string
}

export interface CampaignGitMigrationItem {
  campaign: Campaign
  sourceDocumentId: string
  workspace: CampaignWorkspace
}

export interface CampaignGitMigrationPlan {
  campaigns: CampaignGitMigrationItem[]
  summary: {
    campaignCount: number
    handoffCount: number
    publicationPackCount: number
  }
}

export interface LegacyCampaignArchiveBinding {
  archiveDocumentId: string
  archiveId: string
  campaignId: string
}

type StoredDocument = Record<string, unknown> & { _id: string }

function withoutStorageFields(document: StoredDocument): Record<string, unknown> {
  const {
    _id,
    assets: _assets,
    content: _content,
    contentRef: _contentRef,
    ownerUid: _ownerUid,
    publications: _publications,
    ...metadata
  } = document
  return metadata
}

function recordsEqual(left: Record<string, string>, right: Record<string, string>): boolean {
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])]
  return keys.every(key => left[key] === right[key])
}

export function createCampaignGitMigrationPlan(
  campaignDocuments: StoredDocument[],
  draftDocuments: StoredDocument[],
): CampaignGitMigrationPlan {
  const campaignIds = new Set<string>()
  const drafts = new Map<string, LegacyCampaignDraft>()

  for (const document of draftDocuments) {
    const draft = document as unknown as LegacyCampaignDraft
    if (!draft.campaignId)
      throw new TypeError('Migration input contains a draft without a Campaign ID')
    if (drafts.has(draft.campaignId))
      throw new TypeError(`Migration input contains duplicate drafts for Campaign ${draft.campaignId}`)
    drafts.set(draft.campaignId, structuredClone(draft))
  }

  const campaigns = campaignDocuments.map<CampaignGitMigrationItem>((document) => {
    const campaignId = String(document.id || '')
    if (!campaignId)
      throw new TypeError('Migration input contains a Campaign without an ID')
    if (campaignIds.has(campaignId))
      throw new TypeError(`Migration input contains duplicate Campaign ${campaignId}`)
    campaignIds.add(campaignId)

    const draft = drafts.get(campaignId)
    const embeddedAssets = document.assets as Campaign['assets'] | undefined
    const embeddedContent = document.content as Campaign['content'] | undefined
    const embeddedPublications = document.publications as Campaign['publications'] | undefined
    if (!draft && (!embeddedAssets || !embeddedPublications))
      throw new TypeError(`Migration input has no editable content for Campaign ${campaignId}`)

    const campaign = campaignSchema.parse({
      ...withoutStorageFields(document),
      assets: structuredClone(draft?.assets ?? embeddedAssets ?? []),
      ...(draft
        ? (draft.source ? { content: structuredClone(draft.source) } : {})
        : (embeddedContent ? { content: structuredClone(embeddedContent) } : {})),
      publications: structuredClone(draft?.publications ?? embeddedPublications ?? []),
    })
    const workspace = campaignWorkspaceSchema.parse(createCampaignWorkspace(
      campaign,
      structuredClone(draft?.handoffs ?? []),
    ))
    return { campaign, sourceDocumentId: document._id, workspace }
  })

  for (const campaignId of drafts.keys()) {
    if (!campaignIds.has(campaignId))
      throw new TypeError(`Migration input contains an orphan draft for Campaign ${campaignId}`)
  }

  return {
    campaigns,
    summary: {
      campaignCount: campaigns.length,
      handoffCount: campaigns.reduce((count, item) => count + item.workspace.handoffs.length, 0),
      publicationPackCount: campaigns.reduce((count, item) => count + item.workspace.publications.length, 0),
    },
  }
}

export function createMigratedCampaignControl(
  campaign: Campaign,
  contentRef: CampaignContentRef,
): CampaignControlRecord {
  return campaignControlRecordSchema.parse(createCampaignControlRecord(campaign, contentRef))
}

export function validateLegacyArchiveBindings(
  plan: CampaignGitMigrationPlan,
  archiveDocuments: StoredDocument[],
): LegacyCampaignArchiveBinding[] {
  const campaignById = new Map(plan.campaigns.map(item => [item.campaign.id, item]))
  return archiveDocuments.flatMap((document) => {
    if (document.contentRef)
      return []
    const archiveId = String(document.archiveId || '')
    const campaignId = String(document.campaignId || '')
    const archiveVersion = String(document.archiveVersion || '')
    const createdAt = String(document.createdAt || '')
    const deliverables = document.deliverables as CampaignArchiveDeliverableRecord[] | undefined
    const item = campaignById.get(campaignId)
    if (!archiveId || !archiveVersion || !createdAt || !deliverables || !item)
      throw new TypeError(`Legacy archive cannot be bound safely: ${archiveId || document._id}`)

    const platforms = deliverables.flatMap(deliverable => (
      deliverable.kind === 'platform' && deliverable.platform ? [deliverable.platform] : []
    ))
    const handoffs = deliverables.flatMap((deliverable) => {
      if (deliverable.kind !== 'handoff')
        return []
      const handoffId = deliverable.id.replace(/^handoff:/u, '')
      const handoff = item.workspace.handoffs.find(candidate => candidate.id === handoffId)
      if (!handoff)
        throw new TypeError(`Legacy archive handoff no longer matches Campaign content: ${archiveId}/${handoffId}`)
      return [handoff]
    })
    const candidate = createCampaignArchivePlan({
      archiveId,
      archiveVersion,
      campaign: item.campaign,
      contentRef: {
        branch: 'main',
        commitSha: '0'.repeat(40),
        path: `campaigns/${campaignId}`,
        provider: 'git',
        repository: 'migration/verification',
        treeSha: '0'.repeat(40),
      },
      createdAt: new Date(createdAt),
      handoffs,
      platforms,
    })
    const assetHashes = (assetIds: string[]) => Object.fromEntries(assetIds.map((assetId) => {
      const asset = candidate.manifest.assets.find(value => value.assetId === assetId)
      if (!asset)
        throw new TypeError(`Legacy archive asset no longer matches Campaign content: ${archiveId}/${assetId}`)
      return [assetId, asset.sha256]
    }))
    const expected: CampaignArchiveDeliverableRecord[] = [
      ...candidate.manifest.platforms.map(value => ({
        assetHashes: assetHashes(value.assetIds),
        contentHash: value.contentHash,
        id: `platform:${value.platform}`,
        kind: 'platform' as const,
        platform: value.platform,
        status: 'pending_approval' as const,
      })),
      ...candidate.manifest.handoffs.map(value => ({
        assetHashes: assetHashes(value.assetIds),
        contentHash: value.contentHash,
        id: `handoff:${value.id}`,
        kind: 'handoff' as const,
        status: 'pending_approval' as const,
      })),
    ]
    for (const deliverable of deliverables) {
      const match = expected.find(value => value.id === deliverable.id)
      if (
        !match
        || match.contentHash !== deliverable.contentHash
        || !recordsEqual(match.assetHashes, deliverable.assetHashes)
      ) {
        throw new TypeError(`Legacy archive differs from the cutover working copy: ${archiveId}/${deliverable.id}`)
      }
    }
    if (expected.length !== deliverables.length)
      throw new TypeError(`Legacy archive deliverable set differs from the cutover working copy: ${archiveId}`)
    return [{ archiveDocumentId: document._id, archiveId, campaignId }]
  })
}
