import type {
  ArchiveExecutionLease,
  Campaign,
  CampaignArchiveRecord,
  CampaignArchiveTombstone,
  CampaignDraftRecord,
  ContentSeries,
  StudioProject,
  StudioReceipt,
  StudioStorageDriver,
} from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import process from 'node:process'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { archiveExecutionLeaseSchema, campaignArchiveRecordSchema, campaignArchiveTombstoneSchema, campaignDraftRecordSchema, campaignSchema, contentSeriesSchema, studioProjectSchema } from './studio-schemas'

const ARCHIVE_COLLECTION = 'studio_campaign_archives'
const ARCHIVE_TOMBSTONE_COLLECTION = 'studio_campaign_archive_tombstones'
const CAMPAIGN_COLLECTION = 'studio_campaigns'
const DRAFT_COLLECTION = 'studio_campaign_drafts'
const LEASE_COLLECTION = 'studio_archive_execution_leases'
const RECEIPT_COLLECTION = 'studio_receipts'
const PROJECT_COLLECTION = 'studio_projects'
const SERIES_COLLECTION = 'studio_series'

type StoredCampaign = Omit<Campaign, 'assets' | 'content' | 'publications'> & {
  ownerUid: string
}

interface StoredCampaignArchive extends CampaignArchiveRecord {
  ownerUid: string
}

interface StoredCampaignArchiveTombstone extends CampaignArchiveTombstone {
  ownerUid: string
}

interface StoredCampaignDraft extends CampaignDraftRecord {
  ownerUid: string
}

interface StoredArchiveExecutionLease extends ArchiveExecutionLease {
  ownerUid: string
}

type StoredReceipt = StudioReceipt & { ownerUid: string }

interface StoredSeries extends ContentSeries {
  ownerUid: string
}

interface StoredProject extends StudioProject {
  ownerUid: string
}

type CampaignUpdateField
  = | 'archivedFrom'
    | 'assets'
    | 'content'
    | 'nextAction'
    | 'promotionReason'
    | 'publications'
    | 'queueRank'
    | 'recording'
    | 'series'
    | 'sourceCampaignId'
    | 'stage'
    | 'summary'
    | 'targetDate'
    | 'targetPlatforms'
    | 'title'

type CampaignUpdate = Partial<Pick<Campaign, CampaignUpdateField>>

const DRAFT_CAMPAIGN_FIELDS = new Set<CampaignUpdateField>(['assets', 'content', 'publications'])

export interface StudioRepository {
  createArchiveExecutionLease: (ownerUid: string, lease: ArchiveExecutionLease) => Promise<ArchiveExecutionLease>
  createCampaignArchive: (ownerUid: string, archive: CampaignArchiveRecord) => Promise<{ archive: CampaignArchiveRecord, reused: boolean }>
  createCampaign: (ownerUid: string, campaign: Campaign) => Promise<Campaign>
  createProject: (ownerUid: string, project: StudioProject) => Promise<StudioProject>
  createReceipt: (ownerUid: string, receipt: StudioReceipt) => Promise<StudioReceipt>
  createSeries: (ownerUid: string, series: ContentSeries) => Promise<ContentSeries>
  finalizeCampaignArchiveCleanup: (ownerUid: string, archiveId: string, expectedStatus: 'rejected' | 'superseded', tombstone: CampaignArchiveTombstone) => Promise<CampaignArchiveTombstone>
  getCampaign: (ownerUid: string, campaignId: string) => Promise<Campaign | undefined>
  getCampaignArchive: (ownerUid: string, archiveId: string) => Promise<CampaignArchiveRecord | undefined>
  getCampaignDraft: (ownerUid: string, campaignId: string) => Promise<CampaignDraftRecord | undefined>
  getProject: (ownerUid: string, projectId: string) => Promise<StudioProject | undefined>
  getReceiptByInvocationId: (ownerUid: string, invocationId: string) => Promise<StudioReceipt | undefined>
  getSeries: (ownerUid: string, seriesId: string) => Promise<ContentSeries | undefined>
  listCampaigns: (ownerUid: string) => Promise<Campaign[]>
  listCampaignArchives: (ownerUid: string, campaignId: string) => Promise<CampaignArchiveRecord[]>
  listCampaignArchiveTombstones: (ownerUid: string, campaignId: string) => Promise<CampaignArchiveTombstone[]>
  listArchiveExecutionLeases: (ownerUid: string, campaignId: string) => Promise<ArchiveExecutionLease[]>
  listProjects: (ownerUid: string) => Promise<StudioProject[]>
  listReceipts: (ownerUid: string, limit?: number) => Promise<StudioReceipt[]>
  listSeries: (ownerUid: string) => Promise<ContentSeries[]>
  saveCampaignDraft: (
    ownerUid: string,
    expectedDraftRevision: number,
    draft: CampaignDraftRecord,
  ) => Promise<CampaignDraftRecord>
  updateCampaign: (
    ownerUid: string,
    campaignId: string,
    expectedRevision: number,
    update: CampaignUpdate,
  ) => Promise<Campaign>
  updateCampaignArchive: (
    ownerUid: string,
    archiveId: string,
    expectedStatus: CampaignArchiveRecord['status'],
    archive: CampaignArchiveRecord,
  ) => Promise<CampaignArchiveRecord>
  updateArchiveExecutionLease: (
    ownerUid: string,
    leaseId: string,
    expectedStatus: ArchiveExecutionLease['status'],
    lease: ArchiveExecutionLease,
  ) => Promise<ArchiveExecutionLease>
}

function stripOwner<T extends { ownerUid: string }>(document: T): Omit<T, 'ownerUid'> {
  const { ownerUid: _ownerUid, ...value } = document
  return value
}

function normalizeStudioReceipt(receipt: StudioReceipt): StudioReceipt {
  return {
    ...receipt,
    artifacts: receipt.artifacts ?? [],
    retryable: receipt.retryable ?? false,
    warnings: receipt.warnings ?? [],
  }
}

function createDraftFromCampaign(campaign: Campaign, draftRevision: number): CampaignDraftRecord {
  return campaignDraftRecordSchema.parse({
    assets: campaign.assets,
    campaignId: campaign.id,
    draftRevision,
    handoffs: [],
    publications: campaign.publications,
    ...(campaign.content ? { source: campaign.content } : {}),
    updatedAt: campaign.updatedAt,
  })
}

function createStoredCampaign(campaign: Campaign, ownerUid: string): StoredCampaign {
  const { assets: _assets, content: _content, publications: _publications, ...metadata } = campaign
  return { ...metadata, ownerUid }
}

function hydrateCampaign(document: StoredCampaign, draft: CampaignDraftRecord | undefined): Campaign {
  if (!draft || draft.campaignId !== document.id) {
    throw createError({
      statusCode: 503,
      statusMessage: `Campaign draft is unavailable after the v2 cutover: ${document.id}`,
    })
  }
  return campaignSchema.parse({
    ...stripOwner(document),
    assets: draft.assets,
    ...(draft.source ? { content: draft.source } : {}),
    publications: draft.publications,
  })
}

function splitCampaignUpdate(update: CampaignUpdate): {
  draft: Partial<Pick<Campaign, 'assets' | 'content' | 'publications'>>
  metadata: CampaignUpdate
} {
  const draft: Partial<Pick<Campaign, 'assets' | 'content' | 'publications'>> = {}
  const metadata: CampaignUpdate = {}
  for (const [field, value] of Object.entries(update) as Array<[CampaignUpdateField, Campaign[CampaignUpdateField]]>) {
    if (DRAFT_CAMPAIGN_FIELDS.has(field))
      Object.assign(draft, { [field]: value })
    else
      Object.assign(metadata, { [field]: value })
  }
  return { draft, metadata }
}

function getStorageDriver(event: H3Event): StudioStorageDriver {
  const config = useRuntimeConfig(event)
  const driver = String(config.studioStorageDriver || '')

  if (driver !== 'cloudbase' && driver !== 'memory') {
    throw createError({
      statusCode: 503,
      statusMessage: 'Studio storage driver is invalid',
    })
  }
  if (driver === 'memory' && process.env.NODE_ENV === 'production') {
    throw createError({
      statusCode: 503,
      statusMessage: 'Studio memory storage is disabled in production',
    })
  }

  return driver
}

function createMemoryRepository(): StudioRepository {
  const storage = useStorage('studio')
  const archivesKey = (ownerUid: string) => `campaign-archives:${ownerUid}`
  const campaignsKey = (ownerUid: string) => `campaigns:${ownerUid}`
  const draftsKey = (ownerUid: string) => `campaign-drafts:${ownerUid}`
  const archiveTombstonesKey = (ownerUid: string) => `campaign-archive-tombstones:${ownerUid}`
  const leasesKey = (ownerUid: string) => `archive-execution-leases:${ownerUid}`
  const receiptsKey = (ownerUid: string) => `receipts:${ownerUid}`
  const projectsKey = (ownerUid: string) => `projects:${ownerUid}`
  const seriesKey = (ownerUid: string) => `series:${ownerUid}`

  return {
    async createArchiveExecutionLease(ownerUid, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      const leases = await storage.getItem<ArchiveExecutionLease[]>(leasesKey(ownerUid)) ?? []
      if (leases.some(candidate => candidate.leaseId === lease.leaseId))
        throw createError({ statusCode: 409, statusMessage: 'Archive execution lease already exists' })
      await storage.setItem(leasesKey(ownerUid), [...leases, lease])
      return lease
    },
    async createCampaignArchive(ownerUid, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      const reusable = archives.find(candidate => (
        candidate.campaignId === archive.campaignId
        && candidate.inputHash === archive.inputHash
        && candidate.status === 'pending_approval'
      ))
      if (reusable)
        return { archive: reusable, reused: true }
      if (archives.some(candidate => candidate.archiveId === archive.archiveId || (
        candidate.campaignId === archive.campaignId && candidate.archiveVersion === archive.archiveVersion
      ))) {
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive identity already exists' })
      }
      await storage.setItem(archivesKey(ownerUid), [archive, ...archives])
      return { archive, reused: false }
    },
    async createCampaign(ownerUid, campaign) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      if (campaigns.some(item => item.id === campaign.id)) {
        throw createError({ statusCode: 409, statusMessage: 'Campaign already exists' })
      }
      await storage.setItem(campaignsKey(ownerUid), [campaign, ...campaigns])
      return campaign
    },
    async createProject(ownerUid, project) {
      const projects = await storage.getItem<StudioProject[]>(projectsKey(ownerUid)) ?? []
      if (projects.some(item => item.id === project.id))
        throw createError({ statusCode: 409, statusMessage: 'Project already exists' })
      await storage.setItem(projectsKey(ownerUid), [project, ...projects])
      return project
    },
    async createReceipt(ownerUid, receipt) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      await storage.setItem(receiptsKey(ownerUid), [receipt, ...receipts].slice(0, 200))
      return receipt
    },
    async createSeries(ownerUid, series) {
      const allSeries = await storage.getItem<ContentSeries[]>(seriesKey(ownerUid)) ?? []
      if (allSeries.some(item => item.id === series.id)) {
        throw createError({ statusCode: 409, statusMessage: 'Content series already exists' })
      }
      await storage.setItem(seriesKey(ownerUid), [series, ...allSeries])
      return series
    },
    async finalizeCampaignArchiveCleanup(ownerUid, archiveId, expectedStatus, tombstoneInput) {
      const tombstone = campaignArchiveTombstoneSchema.parse(tombstoneInput)
      if (tombstone.archiveId !== archiveId || tombstone.terminalStatus !== expectedStatus)
        throw createError({ statusCode: 400, statusMessage: 'Campaign archive cleanup identity is invalid' })
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      const archive = archives.find(candidate => candidate.archiveId === archiveId)
      const tombstones = await storage.getItem<CampaignArchiveTombstone[]>(archiveTombstonesKey(ownerUid)) ?? []
      const existing = tombstones.find(candidate => candidate.archiveId === archiveId)
      if (!archive)
        return existing ?? tombstone
      if (archive.status !== expectedStatus)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive is no longer cleanup eligible' })
      await storage.setItem(archiveTombstonesKey(ownerUid), existing ? tombstones : [tombstone, ...tombstones])
      await storage.setItem(archivesKey(ownerUid), archives.filter(candidate => candidate.archiveId !== archiveId))
      return existing ?? tombstone
    },
    async getCampaign(ownerUid, campaignId) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      return campaigns.find(campaign => campaign.id === campaignId)
    },
    async getCampaignArchive(ownerUid, archiveId) {
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      return archives.find(archive => archive.archiveId === archiveId)
    },
    async getCampaignDraft(ownerUid, campaignId) {
      const drafts = await storage.getItem<CampaignDraftRecord[]>(draftsKey(ownerUid)) ?? []
      return drafts.find(draft => draft.campaignId === campaignId)
    },
    async getProject(ownerUid, projectId) {
      const projects = await storage.getItem<StudioProject[]>(projectsKey(ownerUid)) ?? []
      return projects.find(project => project.id === projectId)
    },
    async getReceiptByInvocationId(ownerUid, invocationId) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      return receipts.find(receipt => receipt.invocationId === invocationId)
    },
    async getSeries(ownerUid, seriesId) {
      const allSeries = await storage.getItem<ContentSeries[]>(seriesKey(ownerUid)) ?? []
      return allSeries.find(series => series.id === seriesId)
    },
    async listCampaigns(ownerUid) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      return [...campaigns].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async listCampaignArchives(ownerUid, campaignId) {
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      return archives
        .filter(archive => archive.campaignId === campaignId)
        .sort((left, right) => right.archiveVersion.localeCompare(left.archiveVersion, 'en', { numeric: true }))
    },
    async listCampaignArchiveTombstones(ownerUid, campaignId) {
      const tombstones = await storage.getItem<CampaignArchiveTombstone[]>(archiveTombstonesKey(ownerUid)) ?? []
      return tombstones.filter(tombstone => tombstone.campaignId === campaignId).toSorted((left, right) => right.deletedAt.localeCompare(left.deletedAt))
    },
    async listArchiveExecutionLeases(ownerUid, campaignId) {
      const leases = await storage.getItem<ArchiveExecutionLease[]>(leasesKey(ownerUid)) ?? []
      return leases.filter(lease => lease.campaignId === campaignId)
    },
    async listProjects(ownerUid) {
      const projects = await storage.getItem<StudioProject[]>(projectsKey(ownerUid)) ?? []
      return [...projects].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async listReceipts(ownerUid, limit = 30) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      return receipts.slice(0, limit).map(normalizeStudioReceipt)
    },
    async listSeries(ownerUid) {
      const allSeries = await storage.getItem<ContentSeries[]>(seriesKey(ownerUid)) ?? []
      return [...allSeries].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async saveCampaignDraft(ownerUid, expectedDraftRevision, draftInput) {
      const draft = campaignDraftRecordSchema.parse(draftInput)
      if (draft.draftRevision !== expectedDraftRevision + 1)
        throw createError({ statusCode: 400, statusMessage: 'Draft revision must increment by one' })
      const drafts = await storage.getItem<CampaignDraftRecord[]>(draftsKey(ownerUid)) ?? []
      const index = drafts.findIndex(candidate => candidate.campaignId === draft.campaignId)
      const current = drafts[index]
      if ((current?.draftRevision ?? 0) !== expectedDraftRevision)
        throw createError({ statusCode: 409, statusMessage: 'Campaign draft changed in another session' })
      if (index === -1)
        drafts.push(draft)
      else
        drafts.splice(index, 1, draft)
      await storage.setItem(draftsKey(ownerUid), drafts)
      return draft
    },
    async updateCampaign(ownerUid, campaignId, expectedRevision, update) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      const index = campaigns.findIndex(campaign => campaign.id === campaignId)
      const current = campaigns[index]
      if (!current)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
      if (current.revision !== expectedRevision)
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })

      const campaign = campaignSchema.parse({
        ...current,
        ...update,
        revision: current.revision + 1,
        updatedAt: new Date().toISOString(),
      })
      campaigns.splice(index, 1, campaign)
      await storage.setItem(campaignsKey(ownerUid), campaigns)
      return campaign
    },
    async updateCampaignArchive(ownerUid, archiveId, expectedStatus, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
      if (archive.archiveId !== archiveId)
        throw createError({ statusCode: 400, statusMessage: 'Campaign archive identity cannot change' })
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      const index = archives.findIndex(candidate => candidate.archiveId === archiveId)
      const current = archives[index]
      if (!current)
        throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
      if (current.status !== expectedStatus)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive changed in another session' })
      archives.splice(index, 1, archive)
      await storage.setItem(archivesKey(ownerUid), archives)
      return archive
    },
    async updateArchiveExecutionLease(ownerUid, leaseId, expectedStatus, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      if (lease.leaseId !== leaseId)
        throw createError({ statusCode: 400, statusMessage: 'Archive execution lease identity cannot change' })
      const leases = await storage.getItem<ArchiveExecutionLease[]>(leasesKey(ownerUid)) ?? []
      const index = leases.findIndex(candidate => candidate.leaseId === leaseId)
      const current = leases[index]
      if (!current)
        throw createError({ statusCode: 404, statusMessage: 'Archive execution lease was not found' })
      if (current.status !== expectedStatus)
        throw createError({ statusCode: 409, statusMessage: 'Archive execution lease changed in another session' })
      leases.splice(index, 1, lease)
      await storage.setItem(leasesKey(ownerUid), leases)
      return lease
    },
  }
}

async function createCloudbaseDatabase(environment: string) {
  await import('ws')
  const { default: cloudbase } = await import('@cloudbase/js-sdk')
  return cloudbase.init({ env: environment }).database()
}

function createCloudbaseRepository(event: H3Event): StudioRepository {
  const config = useRuntimeConfig(event)
  const environment = String(config.studioCloudbaseEnvId || '')
  if (!environment) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Studio CloudBase environment is not configured',
    })
  }

  const databasePromise = createCloudbaseDatabase(environment)

  return {
    async createArchiveExecutionLease(ownerUid, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      const database = await databasePromise
      const result = await database.collection(LEASE_COLLECTION).add({ ...lease, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Archive execution lease could not be saved' })
      return lease
    },
    async createCampaignArchive(ownerUid, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
      const database = await databasePromise
      const reusableResult = await database.collection(ARCHIVE_COLLECTION)
        .where({ campaignId: archive.campaignId, inputHash: archive.inputHash, ownerUid, status: 'pending_approval' })
        .limit(1)
        .get()
      const reusable = reusableResult.data[0] as StoredCampaignArchive | undefined
      if (reusable)
        return { archive: campaignArchiveRecordSchema.parse(stripOwner(reusable)), reused: true }

      const versionResult = await database.collection(ARCHIVE_COLLECTION)
        .where({ archiveVersion: archive.archiveVersion, campaignId: archive.campaignId, ownerUid })
        .limit(1)
        .get()
      const versionConflict = versionResult.data[0] as StoredCampaignArchive | undefined
      if (versionConflict?.inputHash === archive.inputHash && versionConflict.status === 'pending_approval')
        return { archive: campaignArchiveRecordSchema.parse(stripOwner(versionConflict)), reused: true }
      if (versionConflict)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive version already exists' })
      const result = await database.collection(ARCHIVE_COLLECTION).add({ ...archive, ownerUid })
      if (result.code) {
        const racedResult = await database.collection(ARCHIVE_COLLECTION)
          .where({ campaignId: archive.campaignId, inputHash: archive.inputHash, ownerUid, status: 'pending_approval' })
          .limit(1)
          .get()
        const raced = racedResult.data[0] as StoredCampaignArchive | undefined
        if (raced)
          return { archive: campaignArchiveRecordSchema.parse(stripOwner(raced)), reused: true }
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign archive could not be saved' })
      }
      return { archive, reused: false }
    },
    async createCampaign(ownerUid, campaign) {
      const database = await databasePromise
      const draft = createDraftFromCampaign(campaign, 1)
      const draftResult = await database.collection(DRAFT_COLLECTION).add({ ...draft, ownerUid })
      if (draftResult.code) {
        throw createError({ statusCode: 502, statusMessage: draftResult.message || 'Campaign draft could not be saved' })
      }
      const result = await database.collection(CAMPAIGN_COLLECTION).add(createStoredCampaign(campaign, ownerUid))
      if (result.code) {
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign could not be saved' })
      }
      return campaign
    },
    async createProject(ownerUid, project) {
      const database = await databasePromise
      const result = await database.collection(PROJECT_COLLECTION).add({ ...project, ownerUid })
      if (result.code) {
        throw createError({ statusCode: 502, statusMessage: result.message || 'Project could not be saved' })
      }
      return project
    },
    async createReceipt(ownerUid, receipt) {
      const database = await databasePromise
      const result = await database.collection(RECEIPT_COLLECTION).add({ ...receipt, ownerUid })
      if (result.code) {
        throw createError({ statusCode: 502, statusMessage: result.message || 'Receipt could not be saved' })
      }
      return receipt
    },
    async createSeries(ownerUid, series) {
      const database = await databasePromise
      const result = await database.collection(SERIES_COLLECTION).add({ ...series, ownerUid })
      if (result.code) {
        throw createError({ statusCode: 502, statusMessage: result.message || 'Content series could not be saved' })
      }
      return series
    },
    async finalizeCampaignArchiveCleanup(ownerUid, archiveId, expectedStatus, tombstoneInput) {
      const tombstone = campaignArchiveTombstoneSchema.parse(tombstoneInput)
      if (tombstone.archiveId !== archiveId || tombstone.terminalStatus !== expectedStatus)
        throw createError({ statusCode: 400, statusMessage: 'Campaign archive cleanup identity is invalid' })
      const database = await databasePromise
      const archive = await this.getCampaignArchive(ownerUid, archiveId)
      const existingResult = await database.collection(ARCHIVE_TOMBSTONE_COLLECTION)
        .where({ archiveId, ownerUid })
        .limit(1)
        .get()
      const existingDocument = existingResult.data[0] as StoredCampaignArchiveTombstone | undefined
      const existing = existingDocument
        ? campaignArchiveTombstoneSchema.parse(stripOwner(existingDocument))
        : undefined
      if (!archive)
        return existing ?? tombstone
      if (archive.status !== expectedStatus)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive is no longer cleanup eligible' })
      if (!existing) {
        const saved = await database.collection(ARCHIVE_TOMBSTONE_COLLECTION).add({ ...tombstone, ownerUid })
        if (saved.code)
          throw createError({ statusCode: 502, statusMessage: saved.message || 'Campaign archive tombstone could not be saved' })
      }
      const removed = await database.collection(ARCHIVE_COLLECTION).where({ archiveId, ownerUid, status: expectedStatus }).remove()
      if (removed.code)
        throw createError({ statusCode: 502, statusMessage: removed.message || 'Campaign archive could not be removed' })
      if (removed.deleted !== undefined && Number(removed.deleted) !== 1)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive changed during cleanup' })
      return existing ?? tombstone
    },
    async getCampaign(ownerUid, campaignId) {
      const database = await databasePromise
      const result = await database.collection(CAMPAIGN_COLLECTION)
        .where({ id: campaignId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredCampaign | undefined
      if (!document)
        return undefined
      return hydrateCampaign(document, await this.getCampaignDraft(ownerUid, campaignId))
    },
    async getCampaignArchive(ownerUid, archiveId) {
      const database = await databasePromise
      const result = await database.collection(ARCHIVE_COLLECTION)
        .where({ archiveId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredCampaignArchive | undefined
      return document ? campaignArchiveRecordSchema.parse(stripOwner(document)) : undefined
    },
    async getCampaignDraft(ownerUid, campaignId) {
      const database = await databasePromise
      const result = await database.collection(DRAFT_COLLECTION)
        .where({ campaignId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredCampaignDraft | undefined
      return document ? campaignDraftRecordSchema.parse(stripOwner(document)) : undefined
    },
    async getProject(ownerUid, projectId) {
      const database = await databasePromise
      const result = await database.collection(PROJECT_COLLECTION)
        .where({ id: projectId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredProject | undefined
      return document ? studioProjectSchema.parse(stripOwner(document)) : undefined
    },
    async getReceiptByInvocationId(ownerUid, invocationId) {
      const database = await databasePromise
      const result = await database.collection(RECEIPT_COLLECTION)
        .where({ invocationId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredReceipt | undefined
      return document ? normalizeStudioReceipt(stripOwner(document)) : undefined
    },
    async getSeries(ownerUid, seriesId) {
      const database = await databasePromise
      const result = await database.collection(SERIES_COLLECTION)
        .where({ id: seriesId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredSeries | undefined
      return document ? contentSeriesSchema.parse(stripOwner(document)) : undefined
    },
    async listCampaigns(ownerUid) {
      const database = await databasePromise
      const [result, draftResult] = await Promise.all([
        database.collection(CAMPAIGN_COLLECTION)
          .where({ ownerUid })
          .orderBy('updatedAt', 'desc')
          .limit(100)
          .get(),
        database.collection(DRAFT_COLLECTION)
          .where({ ownerUid })
          .limit(100)
          .get(),
      ])
      const drafts = new Map(draftResult.data.map((document: unknown) => {
        const draft = campaignDraftRecordSchema.parse(stripOwner(document as StoredCampaignDraft))
        return [draft.campaignId, draft]
      }))
      return result.data.map((document: unknown) => {
        const campaign = document as StoredCampaign
        return hydrateCampaign(campaign, drafts.get(campaign.id))
      })
    },
    async listCampaignArchives(ownerUid, campaignId) {
      const database = await databasePromise
      const result = await database.collection(ARCHIVE_COLLECTION)
        .where({ campaignId, ownerUid })
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get()
      return result.data.map((document: unknown) => (
        campaignArchiveRecordSchema.parse(stripOwner(document as StoredCampaignArchive))
      ))
    },
    async listCampaignArchiveTombstones(ownerUid, campaignId) {
      const database = await databasePromise
      const result = await database.collection(ARCHIVE_TOMBSTONE_COLLECTION)
        .where({ campaignId, ownerUid })
        .orderBy('deletedAt', 'desc')
        .limit(100)
        .get()
      return result.data.map((document: unknown) => (
        campaignArchiveTombstoneSchema.parse(stripOwner(document as StoredCampaignArchiveTombstone))
      ))
    },
    async listArchiveExecutionLeases(ownerUid, campaignId) {
      const database = await databasePromise
      const result = await database.collection(LEASE_COLLECTION)
        .where({ campaignId, ownerUid })
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get()
      return result.data.map((document: unknown) => (
        archiveExecutionLeaseSchema.parse(stripOwner(document as StoredArchiveExecutionLease))
      ))
    },
    async listProjects(ownerUid) {
      const database = await databasePromise
      const result = await database.collection(PROJECT_COLLECTION)
        .where({ ownerUid })
        .orderBy('updatedAt', 'desc')
        .limit(100)
        .get()
      return result.data.map((document: unknown) => {
        return studioProjectSchema.parse(stripOwner(document as StoredProject))
      })
    },
    async listReceipts(ownerUid, limit = 30) {
      const database = await databasePromise
      const result = await database.collection(RECEIPT_COLLECTION)
        .where({ ownerUid })
        .orderBy('createdAt', 'desc')
        .limit(limit)
        .get()
      return result.data.map((document: unknown) => stripOwner(document as StoredReceipt))
        .map(normalizeStudioReceipt)
    },
    async listSeries(ownerUid) {
      const database = await databasePromise
      const result = await database.collection(SERIES_COLLECTION)
        .where({ ownerUid })
        .orderBy('updatedAt', 'desc')
        .limit(100)
        .get()
      return result.data.map((document: unknown) => {
        return contentSeriesSchema.parse(stripOwner(document as StoredSeries))
      })
    },
    async saveCampaignDraft(ownerUid, expectedDraftRevision, draftInput) {
      const draft = campaignDraftRecordSchema.parse(draftInput)
      if (draft.draftRevision !== expectedDraftRevision + 1)
        throw createError({ statusCode: 400, statusMessage: 'Draft revision must increment by one' })
      const database = await databasePromise
      if (expectedDraftRevision === 0) {
        const existing = await this.getCampaignDraft(ownerUid, draft.campaignId)
        if (existing)
          throw createError({ statusCode: 409, statusMessage: 'Campaign draft changed in another session' })
        const result = await database.collection(DRAFT_COLLECTION).add({ ...draft, ownerUid })
        if (result.code)
          throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign draft could not be saved' })
        return draft
      }
      const result = await database.collection(DRAFT_COLLECTION)
        .where({ campaignId: draft.campaignId, draftRevision: expectedDraftRevision, ownerUid })
        .update(draft)
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign draft could not be saved' })
      if (result.updated !== 1)
        throw createError({ statusCode: 409, statusMessage: 'Campaign draft changed in another session' })
      return draft
    },
    async updateCampaign(ownerUid, campaignId, expectedRevision, update) {
      const database = await databasePromise
      const now = new Date().toISOString()
      const current = await this.getCampaign(ownerUid, campaignId)
      if (!current)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
      if (current.revision !== expectedRevision)
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      const { draft: draftUpdate, metadata } = splitCampaignUpdate(update)
      const nextCampaign = campaignSchema.parse({
        ...current,
        ...metadata,
        ...draftUpdate,
        revision: expectedRevision + 1,
        updatedAt: now,
      })
      let previousDraft: CampaignDraftRecord | undefined
      if (Object.keys(draftUpdate).length) {
        const currentDraft = await this.getCampaignDraft(ownerUid, campaignId)
        if (!currentDraft)
          throw createError({ statusCode: 503, statusMessage: 'Campaign draft is unavailable after the v2 cutover' })
        previousDraft = currentDraft
        await this.saveCampaignDraft(ownerUid, currentDraft.draftRevision, {
          ...currentDraft,
          assets: nextCampaign.assets,
          draftRevision: currentDraft.draftRevision + 1,
          publications: nextCampaign.publications,
          ...(nextCampaign.content ? { source: nextCampaign.content } : { source: undefined }),
          updatedAt: now,
        })
      }
      const result = await database.collection(CAMPAIGN_COLLECTION)
        .where({ id: campaignId, ownerUid, revision: expectedRevision })
        .update({
          ...metadata,
          revision: expectedRevision + 1,
          updatedAt: now,
        })
      if (result.code) {
        await restoreCampaignDraft(this, ownerUid, previousDraft, now)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign could not be updated' })
      }
      if (result.updated !== 1) {
        await restoreCampaignDraft(this, ownerUid, previousDraft, now)
        const latest = await this.getCampaign(ownerUid, campaignId)
        if (!latest)
          throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      }

      const campaign = await this.getCampaign(ownerUid, campaignId)
      if (!campaign)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found after update' })
      return campaign
    },
    async updateCampaignArchive(ownerUid, archiveId, expectedStatus, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
      if (archive.archiveId !== archiveId)
        throw createError({ statusCode: 400, statusMessage: 'Campaign archive identity cannot change' })
      const database = await databasePromise
      const result = await database.collection(ARCHIVE_COLLECTION)
        .where({ archiveId, ownerUid, status: expectedStatus })
        .update(archive)
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign archive could not be updated' })
      if (result.updated !== 1) {
        const current = await this.getCampaignArchive(ownerUid, archiveId)
        if (!current)
          throw createError({ statusCode: 404, statusMessage: 'Campaign archive was not found' })
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive changed in another session' })
      }
      return archive
    },
    async updateArchiveExecutionLease(ownerUid, leaseId, expectedStatus, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      if (lease.leaseId !== leaseId)
        throw createError({ statusCode: 400, statusMessage: 'Archive execution lease identity cannot change' })
      const database = await databasePromise
      const result = await database.collection(LEASE_COLLECTION)
        .where({ leaseId, ownerUid, status: expectedStatus })
        .update(lease)
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Archive execution lease could not be updated' })
      if (result.updated !== 1)
        throw createError({ statusCode: 409, statusMessage: 'Archive execution lease changed in another session' })
      return lease
    },
  }
}

export function getStudioCollections(): { archiveTombstones: string, archives: string, campaigns: string, drafts: string, leases: string, projects: string, receipts: string, series: string } {
  return { archiveTombstones: ARCHIVE_TOMBSTONE_COLLECTION, archives: ARCHIVE_COLLECTION, campaigns: CAMPAIGN_COLLECTION, drafts: DRAFT_COLLECTION, leases: LEASE_COLLECTION, projects: PROJECT_COLLECTION, receipts: RECEIPT_COLLECTION, series: SERIES_COLLECTION }
}

async function restoreCampaignDraft(
  repository: StudioRepository,
  ownerUid: string,
  previous: CampaignDraftRecord | undefined,
  updatedAt: string,
): Promise<void> {
  if (!previous)
    return
  try {
    await repository.saveCampaignDraft(ownerUid, previous.draftRevision + 1, {
      ...previous,
      draftRevision: previous.draftRevision + 2,
      updatedAt,
    })
  }
  catch {
    throw createError({ statusCode: 503, statusMessage: 'Campaign metadata conflicted and its draft requires reconciliation' })
  }
}

export function getStudioRepository(event: H3Event): { driver: StudioStorageDriver, repository: StudioRepository } {
  const driver = getStorageDriver(event)
  return {
    driver,
    repository: driver === 'cloudbase' ? createCloudbaseRepository(event) : createMemoryRepository(),
  }
}
