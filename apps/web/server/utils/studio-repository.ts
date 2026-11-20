import type cloudbaseSdk from '@cloudbase/js-sdk'
import type {
  ArchiveExecutionLease,
  Campaign,
  CampaignArchiveRecord,
  CampaignArchiveTombstone,
  CampaignControlRecord,
  CampaignShareHandoffDraft,
  CampaignWorkspaceRevision,
  ContentSeries,
  StudioProject,
  StudioReceipt,
  StudioStorageDriver,
} from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import { createRequire } from 'node:module'
import process from 'node:process'
import {
  composeCampaign,
  createCampaignControlRecord,
  createCampaignWorkspace,
  encodeCampaignWorkspace,
  invalidatePublicationApprovals,
  mergeCampaignWorkspace,
} from '@yunyoujun/studio-core'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { getCampaignWorkspaceStore } from './campaign-workspace-resolver'
import {
  archiveExecutionLeaseSchema,
  campaignArchiveRecordSchema,
  campaignArchiveTombstoneSchema,
  campaignControlRecordSchema,
  campaignSchema,
  campaignWorkspaceSchema,
  contentSeriesSchema,
  studioProjectSchema,
} from './studio-schemas'

const studioRequire = createRequire(import.meta.url)
const ARCHIVE_COLLECTION = 'studio_campaign_archives'
const ARCHIVE_TOMBSTONE_COLLECTION = 'studio_campaign_archive_tombstones'
const CAMPAIGN_COLLECTION = 'studio_campaigns'
const LEASE_COLLECTION = 'studio_archive_execution_leases'
const PROJECT_COLLECTION = 'studio_projects'
const RECEIPT_COLLECTION = 'studio_receipts'
const SERIES_COLLECTION = 'studio_series'

interface StoredCampaignControl extends CampaignControlRecord {
  ownerUid: string
}

interface StoredCampaignArchive extends CampaignArchiveRecord {
  ownerUid: string
}

interface StoredCampaignArchiveTombstone extends CampaignArchiveTombstone {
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
    | 'measurements'
    | 'reviewNotes'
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

export interface CampaignContentReconcileResult {
  errors: Array<{ campaignId: string, message: string }>
  unchanged: string[]
  updated: string[]
}

interface SharedRepository {
  createArchiveExecutionLease: (ownerUid: string, lease: ArchiveExecutionLease) => Promise<ArchiveExecutionLease>
  createCampaignArchive: (ownerUid: string, archive: CampaignArchiveRecord) => Promise<{ archive: CampaignArchiveRecord, reused: boolean }>
  createProject: (ownerUid: string, project: StudioProject) => Promise<StudioProject>
  createReceipt: (ownerUid: string, receipt: StudioReceipt) => Promise<StudioReceipt>
  createSeries: (ownerUid: string, series: ContentSeries) => Promise<ContentSeries>
  finalizeCampaignArchiveCleanup: (ownerUid: string, archiveId: string, expectedStatus: 'rejected' | 'superseded', tombstone: CampaignArchiveTombstone) => Promise<CampaignArchiveTombstone>
  getCampaignArchive: (ownerUid: string, archiveId: string) => Promise<CampaignArchiveRecord | undefined>
  getProject: (ownerUid: string, projectId: string) => Promise<StudioProject | undefined>
  getReceiptByInvocationId: (ownerUid: string, invocationId: string) => Promise<StudioReceipt | undefined>
  getSeries: (ownerUid: string, seriesId: string) => Promise<ContentSeries | undefined>
  listArchiveExecutionLeases: (ownerUid: string, campaignId: string) => Promise<ArchiveExecutionLease[]>
  listCampaignArchives: (ownerUid: string, campaignId: string) => Promise<CampaignArchiveRecord[]>
  listCampaignArchiveTombstones: (ownerUid: string, campaignId: string) => Promise<CampaignArchiveTombstone[]>
  listProjects: (ownerUid: string) => Promise<StudioProject[]>
  listReceipts: (ownerUid: string, limit?: number) => Promise<StudioReceipt[]>
  listSeries: (ownerUid: string) => Promise<ContentSeries[]>
  updateArchiveExecutionLease: (ownerUid: string, leaseId: string, expectedStatus: ArchiveExecutionLease['status'], lease: ArchiveExecutionLease) => Promise<ArchiveExecutionLease>
  updateCampaignArchive: (ownerUid: string, archiveId: string, expectedStatus: CampaignArchiveRecord['status'], archive: CampaignArchiveRecord) => Promise<CampaignArchiveRecord>
}

interface CampaignControlRepository extends SharedRepository {
  createCampaignControl: (ownerUid: string, campaign: CampaignControlRecord) => Promise<CampaignControlRecord>
  getCampaignControl: (ownerUid: string, campaignId: string) => Promise<CampaignControlRecord | undefined>
  listCampaignControls: (ownerUid: string) => Promise<CampaignControlRecord[]>
  updateCampaignControl: (ownerUid: string, campaignId: string, expectedRevision: number, campaign: CampaignControlRecord) => Promise<CampaignControlRecord>
}

export interface StudioRepository extends SharedRepository {
  createCampaign: (ownerUid: string, campaign: Campaign) => Promise<Campaign>
  getCampaign: (ownerUid: string, campaignId: string) => Promise<Campaign | undefined>
  getCampaignWorkspace: (ownerUid: string, campaignId: string) => Promise<CampaignWorkspaceRevision | undefined>
  listCampaigns: (ownerUid: string) => Promise<Campaign[]>
  reconcileCampaignContent: (ownerUid: string, campaignId: string) => Promise<{ campaign: Campaign, updated: boolean }>
  reconcileCampaignContents: (ownerUid: string) => Promise<CampaignContentReconcileResult>
  updateCampaign: (ownerUid: string, campaignId: string, expectedRevision: number, update: CampaignUpdate) => Promise<Campaign>
  updateCampaignHandoffs: (ownerUid: string, campaignId: string, expectedRevision: number, handoffs: CampaignShareHandoffDraft[]) => Promise<Campaign>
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

function getStorageDriver(event: H3Event): StudioStorageDriver {
  const config = useRuntimeConfig(event)
  const driver = String(config.studioStorageDriver || '')
  if (driver !== 'cloudbase' && driver !== 'memory')
    throw createError({ statusCode: 503, statusMessage: 'Studio storage driver is invalid' })
  if (driver === 'memory' && process.env.NODE_ENV === 'production')
    throw createError({ statusCode: 503, statusMessage: 'Studio memory storage is disabled in production' })
  return driver
}

function createStudioRepository(event: H3Event, controls: CampaignControlRepository): StudioRepository {
  const { store: workspaces } = getCampaignWorkspaceStore(event)

  async function readCampaign(ownerUid: string, control: CampaignControlRecord): Promise<Campaign> {
    const revision = await workspaces.read(ownerUid, control.contentRef)
    const workspace = campaignWorkspaceSchema.parse(revision.workspace)
    return campaignSchema.parse(composeCampaign(control, workspace))
  }

  async function reconcileControl(ownerUid: string, currentControl: CampaignControlRecord): Promise<{ campaign: Campaign, updated: boolean }> {
    if (currentControl.publications.some(publication => publication.dispatch?.state === 'in_progress'))
      throw createError({ statusCode: 409, statusMessage: 'Campaign content cannot reconcile during an active publication dispatch' })
    let headRevision: CampaignWorkspaceRevision
    try {
      headRevision = await workspaces.readHead(ownerUid, currentControl.id)
      campaignWorkspaceSchema.parse(headRevision.workspace)
    }
    catch (cause) {
      if (cause && typeof cause === 'object' && 'statusCode' in cause)
        throw cause
      throw createError({
        cause,
        statusCode: 409,
        statusMessage: 'Campaign Git head is not a valid Studio workspace',
      })
    }
    if (headRevision.contentRef.treeSha === currentControl.contentRef.treeSha) {
      return {
        campaign: campaignSchema.parse(composeCampaign(currentControl, headRevision.workspace)),
        updated: false,
      }
    }
    let headCampaign: Campaign
    try {
      headCampaign = composeCampaign(currentControl, headRevision.workspace)
    }
    catch (cause) {
      throw createError({
        cause,
        statusCode: 409,
        statusMessage: 'Campaign Git head does not match its Studio controls',
      })
    }
    const nextCampaign = campaignSchema.parse({
      ...headCampaign,
      publications: invalidatePublicationApprovals(headCampaign.publications),
      revision: currentControl.revision + 1,
      updatedAt: new Date().toISOString(),
    })
    const nextControl = campaignControlRecordSchema.parse(createCampaignControlRecord(nextCampaign, headRevision.contentRef))
    await controls.updateCampaignControl(ownerUid, currentControl.id, currentControl.revision, nextControl)
    return { campaign: nextCampaign, updated: true }
  }

  return {
    ...controls,
    async createCampaign(ownerUid, campaignInput) {
      const campaign = campaignSchema.parse(campaignInput)
      const revision = await workspaces.checkpoint({
        message: `feat(content): add ${campaign.id}`,
        ownerUid,
        workspace: createCampaignWorkspace(campaign),
      })
      const control = campaignControlRecordSchema.parse(createCampaignControlRecord(campaign, revision.contentRef))
      await controls.createCampaignControl(ownerUid, control)
      return campaign
    },
    async getCampaign(ownerUid, campaignId) {
      const control = await controls.getCampaignControl(ownerUid, campaignId)
      return control ? readCampaign(ownerUid, control) : undefined
    },
    async getCampaignWorkspace(ownerUid, campaignId) {
      const control = await controls.getCampaignControl(ownerUid, campaignId)
      return control ? workspaces.read(ownerUid, control.contentRef) : undefined
    },
    async listCampaigns(ownerUid) {
      const allControls = await controls.listCampaignControls(ownerUid)
      return Promise.all(allControls.map(async (control) => {
        try {
          return (await reconcileControl(ownerUid, control)).campaign
        }
        catch {
          return readCampaign(ownerUid, control)
        }
      }))
    },
    async reconcileCampaignContent(ownerUid, campaignId) {
      const currentControl = await controls.getCampaignControl(ownerUid, campaignId)
      if (!currentControl)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
      return reconcileControl(ownerUid, currentControl)
    },
    async reconcileCampaignContents(ownerUid) {
      const allControls = await controls.listCampaignControls(ownerUid)
      const result: CampaignContentReconcileResult = { errors: [], unchanged: [], updated: [] }
      for (const control of allControls) {
        try {
          const reconciled = await reconcileControl(ownerUid, control)
          result[reconciled.updated ? 'updated' : 'unchanged'].push(control.id)
        }
        catch (error) {
          result.errors.push({
            campaignId: control.id,
            message: error instanceof Error ? error.message : 'Campaign content reconciliation failed',
          })
        }
      }
      return result
    },
    async updateCampaign(ownerUid, campaignId, expectedRevision, update) {
      const currentControl = await controls.getCampaignControl(ownerUid, campaignId)
      if (!currentControl)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
      if (currentControl.revision !== expectedRevision)
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      const currentRevision = await workspaces.read(ownerUid, currentControl.contentRef)
      const current = campaignSchema.parse(composeCampaign(currentControl, currentRevision.workspace))
      const next = campaignSchema.parse({
        ...current,
        ...update,
        revision: expectedRevision + 1,
        updatedAt: new Date().toISOString(),
      })
      const nextWorkspace = mergeCampaignWorkspace(currentRevision.workspace, { ...next, updatedAt: currentRevision.workspace.updatedAt })
      const workspaceChanged = JSON.stringify(encodeCampaignWorkspace(nextWorkspace))
        !== JSON.stringify(encodeCampaignWorkspace(currentRevision.workspace))
      const nextRevision = workspaceChanged
        ? await workspaces.checkpoint({
            expectedContentRef: currentControl.contentRef,
            message: `feat(content): checkpoint ${campaignId}`,
            ownerUid,
            workspace: { ...nextWorkspace, updatedAt: next.updatedAt },
          })
        : currentRevision
      const nextControl = campaignControlRecordSchema.parse(createCampaignControlRecord(next, nextRevision.contentRef))
      await controls.updateCampaignControl(ownerUid, campaignId, expectedRevision, nextControl)
      return next
    },
    async updateCampaignHandoffs(ownerUid, campaignId, expectedRevision, handoffs) {
      const currentControl = await controls.getCampaignControl(ownerUid, campaignId)
      if (!currentControl)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
      if (currentControl.revision !== expectedRevision)
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      const currentRevision = await workspaces.read(ownerUid, currentControl.contentRef)
      const nextHandoffs = structuredClone(handoffs)
      if (JSON.stringify(currentRevision.workspace.handoffs) === JSON.stringify(nextHandoffs))
        return campaignSchema.parse(composeCampaign(currentControl, currentRevision.workspace))
      const now = new Date().toISOString()
      const nextWorkspace = campaignWorkspaceSchema.parse({
        ...currentRevision.workspace,
        handoffs: nextHandoffs,
        updatedAt: now,
      })
      const nextRevision = await workspaces.checkpoint({
        expectedContentRef: currentControl.contentRef,
        message: `feat(content): update ${campaignId} handoffs`,
        ownerUid,
        workspace: nextWorkspace,
      })
      const currentCampaign = campaignSchema.parse(composeCampaign(currentControl, currentRevision.workspace))
      const nextCampaign = campaignSchema.parse({ ...currentCampaign, revision: expectedRevision + 1, updatedAt: now })
      const nextControl = campaignControlRecordSchema.parse(createCampaignControlRecord(nextCampaign, nextRevision.contentRef))
      await controls.updateCampaignControl(ownerUid, campaignId, expectedRevision, nextControl)
      return nextCampaign
    },
  }
}

function createMemoryControlRepository(): CampaignControlRepository {
  const storage = useStorage('studio')
  const archiveTombstonesKey = (ownerUid: string) => `campaign-archive-tombstones:${ownerUid}`
  const archivesKey = (ownerUid: string) => `campaign-archives:${ownerUid}`
  const campaignsKey = (ownerUid: string) => `campaign-controls:${ownerUid}`
  const leasesKey = (ownerUid: string) => `archive-execution-leases:${ownerUid}`
  const projectsKey = (ownerUid: string) => `projects:${ownerUid}`
  const receiptsKey = (ownerUid: string) => `receipts:${ownerUid}`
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
      const reusable = archives.find(candidate => candidate.campaignId === archive.campaignId && candidate.inputHash === archive.inputHash && candidate.status === 'pending_approval')
      if (reusable)
        return { archive: reusable, reused: true }
      if (archives.some(candidate => candidate.archiveId === archive.archiveId || (candidate.campaignId === archive.campaignId && candidate.archiveVersion === archive.archiveVersion)))
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive identity already exists' })
      await storage.setItem(archivesKey(ownerUid), [archive, ...archives])
      return { archive, reused: false }
    },
    async createCampaignControl(ownerUid, campaignInput) {
      const campaign = campaignControlRecordSchema.parse(campaignInput)
      const campaigns = await storage.getItem<CampaignControlRecord[]>(campaignsKey(ownerUid)) ?? []
      if (campaigns.some(candidate => candidate.id === campaign.id))
        throw createError({ statusCode: 409, statusMessage: 'Campaign already exists' })
      await storage.setItem(campaignsKey(ownerUid), [campaign, ...campaigns])
      return campaign
    },
    async createProject(ownerUid, projectInput) {
      const project = studioProjectSchema.parse(projectInput)
      const projects = await storage.getItem<StudioProject[]>(projectsKey(ownerUid)) ?? []
      if (projects.some(candidate => candidate.id === project.id))
        throw createError({ statusCode: 409, statusMessage: 'Project already exists' })
      await storage.setItem(projectsKey(ownerUid), [project, ...projects])
      return project
    },
    async createReceipt(ownerUid, receipt) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      await storage.setItem(receiptsKey(ownerUid), [receipt, ...receipts].slice(0, 200))
      return receipt
    },
    async createSeries(ownerUid, seriesInput) {
      const series = contentSeriesSchema.parse(seriesInput)
      const allSeries = await storage.getItem<ContentSeries[]>(seriesKey(ownerUid)) ?? []
      if (allSeries.some(candidate => candidate.id === series.id))
        throw createError({ statusCode: 409, statusMessage: 'Content series already exists' })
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
    async getCampaignArchive(ownerUid, archiveId) {
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      return archives.find(archive => archive.archiveId === archiveId)
    },
    async getCampaignControl(ownerUid, campaignId) {
      const campaigns = await storage.getItem<CampaignControlRecord[]>(campaignsKey(ownerUid)) ?? []
      return campaigns.find(campaign => campaign.id === campaignId)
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
    async listArchiveExecutionLeases(ownerUid, campaignId) {
      const leases = await storage.getItem<ArchiveExecutionLease[]>(leasesKey(ownerUid)) ?? []
      return leases.filter(lease => lease.campaignId === campaignId)
    },
    async listCampaignArchives(ownerUid, campaignId) {
      const archives = await storage.getItem<CampaignArchiveRecord[]>(archivesKey(ownerUid)) ?? []
      return archives.filter(archive => archive.campaignId === campaignId).toSorted((left, right) => right.archiveVersion.localeCompare(left.archiveVersion, 'en', { numeric: true }))
    },
    async listCampaignArchiveTombstones(ownerUid, campaignId) {
      const tombstones = await storage.getItem<CampaignArchiveTombstone[]>(archiveTombstonesKey(ownerUid)) ?? []
      return tombstones.filter(tombstone => tombstone.campaignId === campaignId).toSorted((left, right) => right.deletedAt.localeCompare(left.deletedAt))
    },
    async listCampaignControls(ownerUid) {
      const campaigns = await storage.getItem<CampaignControlRecord[]>(campaignsKey(ownerUid)) ?? []
      return campaigns.toSorted((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async listProjects(ownerUid) {
      const projects = await storage.getItem<StudioProject[]>(projectsKey(ownerUid)) ?? []
      return projects.toSorted((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async listReceipts(ownerUid, limit = 30) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      return receipts.slice(0, limit).map(normalizeStudioReceipt)
    },
    async listSeries(ownerUid) {
      const allSeries = await storage.getItem<ContentSeries[]>(seriesKey(ownerUid)) ?? []
      return allSeries.toSorted((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async updateArchiveExecutionLease(ownerUid, leaseId, expectedStatus, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      const leases = await storage.getItem<ArchiveExecutionLease[]>(leasesKey(ownerUid)) ?? []
      const index = leases.findIndex(candidate => candidate.leaseId === leaseId)
      const current = leases[index]
      if (!current || current.status !== expectedStatus)
        throw createError({ statusCode: 409, statusMessage: 'Archive execution lease changed in another session' })
      leases.splice(index, 1, lease)
      await storage.setItem(leasesKey(ownerUid), leases)
      return lease
    },
    async updateCampaignArchive(ownerUid, archiveId, expectedStatus, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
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
    async updateCampaignControl(ownerUid, campaignId, expectedRevision, campaignInput) {
      const campaign = campaignControlRecordSchema.parse(campaignInput)
      const campaigns = await storage.getItem<CampaignControlRecord[]>(campaignsKey(ownerUid)) ?? []
      const index = campaigns.findIndex(candidate => candidate.id === campaignId)
      const current = campaigns[index]
      if (!current)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
      if (current.revision !== expectedRevision || campaign.revision !== expectedRevision + 1)
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      campaigns.splice(index, 1, campaign)
      await storage.setItem(campaignsKey(ownerUid), campaigns)
      return campaign
    },
  }
}

async function createCloudbaseDatabase(environment: string) {
  await import('ws')
  // The SDK's Node ESM build passes a read-only fs namespace to graceful-fs.
  const cloudbase = studioRequire('@cloudbase/js-sdk') as typeof cloudbaseSdk
  return cloudbase.init({ env: environment }).database()
}

function createCloudbaseControlRepository(event: H3Event): CampaignControlRepository {
  const environment = String(useRuntimeConfig(event).studioCloudbaseEnvId || '')
  if (!environment)
    throw createError({ statusCode: 503, statusMessage: 'Studio CloudBase environment is not configured' })
  const databasePromise = createCloudbaseDatabase(environment)

  return {
    async createArchiveExecutionLease(ownerUid, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      const result = await (await databasePromise).collection(LEASE_COLLECTION).add({ ...lease, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Archive execution lease could not be saved' })
      return lease
    },
    async createCampaignArchive(ownerUid, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
      const database = await databasePromise
      const reusableResult = await database.collection(ARCHIVE_COLLECTION).where({ campaignId: archive.campaignId, inputHash: archive.inputHash, ownerUid, status: 'pending_approval' }).limit(1).get()
      const reusable = reusableResult.data[0] as StoredCampaignArchive | undefined
      if (reusable)
        return { archive: campaignArchiveRecordSchema.parse(stripOwner(reusable)), reused: true }
      const versionResult = await database.collection(ARCHIVE_COLLECTION).where({ archiveVersion: archive.archiveVersion, campaignId: archive.campaignId, ownerUid }).limit(1).get()
      const conflict = versionResult.data[0] as StoredCampaignArchive | undefined
      if (conflict?.inputHash === archive.inputHash && conflict.status === 'pending_approval')
        return { archive: campaignArchiveRecordSchema.parse(stripOwner(conflict)), reused: true }
      if (conflict)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive version already exists' })
      const result = await database.collection(ARCHIVE_COLLECTION).add({ ...archive, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign archive could not be saved' })
      return { archive, reused: false }
    },
    async createCampaignControl(ownerUid, campaignInput) {
      const campaign = campaignControlRecordSchema.parse(campaignInput)
      const result = await (await databasePromise).collection(CAMPAIGN_COLLECTION).add({ ...campaign, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign control could not be saved' })
      return campaign
    },
    async createProject(ownerUid, projectInput) {
      const project = studioProjectSchema.parse(projectInput)
      const result = await (await databasePromise).collection(PROJECT_COLLECTION).add({ ...project, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Project could not be saved' })
      return project
    },
    async createReceipt(ownerUid, receipt) {
      const result = await (await databasePromise).collection(RECEIPT_COLLECTION).add({ ...receipt, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Receipt could not be saved' })
      return receipt
    },
    async createSeries(ownerUid, seriesInput) {
      const series = contentSeriesSchema.parse(seriesInput)
      const result = await (await databasePromise).collection(SERIES_COLLECTION).add({ ...series, ownerUid })
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Content series could not be saved' })
      return series
    },
    async finalizeCampaignArchiveCleanup(ownerUid, archiveId, expectedStatus, tombstoneInput) {
      const tombstone = campaignArchiveTombstoneSchema.parse(tombstoneInput)
      if (tombstone.archiveId !== archiveId || tombstone.terminalStatus !== expectedStatus)
        throw createError({ statusCode: 400, statusMessage: 'Campaign archive cleanup identity is invalid' })
      const database = await databasePromise
      const archive = await this.getCampaignArchive(ownerUid, archiveId)
      const existingResult = await database.collection(ARCHIVE_TOMBSTONE_COLLECTION).where({ archiveId, ownerUid }).limit(1).get()
      const existingDocument = existingResult.data[0] as StoredCampaignArchiveTombstone | undefined
      const existing = existingDocument ? campaignArchiveTombstoneSchema.parse(stripOwner(existingDocument)) : undefined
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
    async getCampaignArchive(ownerUid, archiveId) {
      const result = await (await databasePromise).collection(ARCHIVE_COLLECTION).where({ archiveId, ownerUid }).limit(1).get()
      const document = result.data[0] as StoredCampaignArchive | undefined
      return document ? campaignArchiveRecordSchema.parse(stripOwner(document)) : undefined
    },
    async getCampaignControl(ownerUid, campaignId) {
      const result = await (await databasePromise).collection(CAMPAIGN_COLLECTION).where({ id: campaignId, ownerUid }).limit(1).get()
      const document = result.data[0] as StoredCampaignControl | undefined
      return document ? campaignControlRecordSchema.parse(stripOwner(document)) : undefined
    },
    async getProject(ownerUid, projectId) {
      const result = await (await databasePromise).collection(PROJECT_COLLECTION).where({ id: projectId, ownerUid }).limit(1).get()
      const document = result.data[0] as StoredProject | undefined
      return document ? studioProjectSchema.parse(stripOwner(document)) : undefined
    },
    async getReceiptByInvocationId(ownerUid, invocationId) {
      const result = await (await databasePromise).collection(RECEIPT_COLLECTION).where({ invocationId, ownerUid }).limit(1).get()
      const document = result.data[0] as StoredReceipt | undefined
      return document ? normalizeStudioReceipt(stripOwner(document)) : undefined
    },
    async getSeries(ownerUid, seriesId) {
      const result = await (await databasePromise).collection(SERIES_COLLECTION).where({ id: seriesId, ownerUid }).limit(1).get()
      const document = result.data[0] as StoredSeries | undefined
      return document ? contentSeriesSchema.parse(stripOwner(document)) : undefined
    },
    async listArchiveExecutionLeases(ownerUid, campaignId) {
      const result = await (await databasePromise).collection(LEASE_COLLECTION).where({ campaignId, ownerUid }).orderBy('createdAt', 'desc').limit(100).get()
      return result.data.map((document: unknown) => archiveExecutionLeaseSchema.parse(stripOwner(document as StoredArchiveExecutionLease)))
    },
    async listCampaignArchives(ownerUid, campaignId) {
      const result = await (await databasePromise).collection(ARCHIVE_COLLECTION).where({ campaignId, ownerUid }).orderBy('createdAt', 'desc').limit(100).get()
      return result.data.map((document: unknown) => campaignArchiveRecordSchema.parse(stripOwner(document as StoredCampaignArchive)))
    },
    async listCampaignArchiveTombstones(ownerUid, campaignId) {
      const result = await (await databasePromise).collection(ARCHIVE_TOMBSTONE_COLLECTION).where({ campaignId, ownerUid }).orderBy('deletedAt', 'desc').limit(100).get()
      return result.data.map((document: unknown) => campaignArchiveTombstoneSchema.parse(stripOwner(document as StoredCampaignArchiveTombstone)))
    },
    async listCampaignControls(ownerUid) {
      const result = await (await databasePromise).collection(CAMPAIGN_COLLECTION).where({ ownerUid }).orderBy('updatedAt', 'desc').limit(100).get()
      return result.data.map((document: unknown) => campaignControlRecordSchema.parse(stripOwner(document as StoredCampaignControl)))
    },
    async listProjects(ownerUid) {
      const result = await (await databasePromise).collection(PROJECT_COLLECTION).where({ ownerUid }).orderBy('updatedAt', 'desc').limit(100).get()
      return result.data.map((document: unknown) => studioProjectSchema.parse(stripOwner(document as StoredProject)))
    },
    async listReceipts(ownerUid, limit = 30) {
      const result = await (await databasePromise).collection(RECEIPT_COLLECTION).where({ ownerUid }).orderBy('createdAt', 'desc').limit(limit).get()
      return result.data.map((document: unknown) => stripOwner(document as StoredReceipt)).map(normalizeStudioReceipt)
    },
    async listSeries(ownerUid) {
      const result = await (await databasePromise).collection(SERIES_COLLECTION).where({ ownerUid }).orderBy('updatedAt', 'desc').limit(100).get()
      return result.data.map((document: unknown) => contentSeriesSchema.parse(stripOwner(document as StoredSeries)))
    },
    async updateArchiveExecutionLease(ownerUid, leaseId, expectedStatus, leaseInput) {
      const lease = archiveExecutionLeaseSchema.parse(leaseInput)
      const result = await (await databasePromise).collection(LEASE_COLLECTION).where({ leaseId, ownerUid, status: expectedStatus }).update(lease)
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Archive execution lease could not be updated' })
      if (result.updated !== 1)
        throw createError({ statusCode: 409, statusMessage: 'Archive execution lease changed in another session' })
      return lease
    },
    async updateCampaignArchive(ownerUid, archiveId, expectedStatus, archiveInput) {
      const archive = campaignArchiveRecordSchema.parse(archiveInput)
      const result = await (await databasePromise).collection(ARCHIVE_COLLECTION).where({ archiveId, ownerUid, status: expectedStatus }).update(archive)
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign archive could not be updated' })
      if (result.updated !== 1)
        throw createError({ statusCode: 409, statusMessage: 'Campaign archive changed in another session' })
      return archive
    },
    async updateCampaignControl(ownerUid, campaignId, expectedRevision, campaignInput) {
      const campaign = campaignControlRecordSchema.parse(campaignInput)
      if (campaign.id !== campaignId || campaign.revision !== expectedRevision + 1)
        throw createError({ statusCode: 400, statusMessage: 'Campaign control revision is invalid' })
      const result = await (await databasePromise).collection(CAMPAIGN_COLLECTION).where({ id: campaignId, ownerUid, revision: expectedRevision }).update(campaign)
      if (result.code)
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign control could not be updated' })
      if (result.updated !== 1)
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      return campaign
    },
  }
}

export function getStudioCollections(): { archiveTombstones: string, archives: string, campaigns: string, leases: string, projects: string, receipts: string, series: string } {
  return {
    archiveTombstones: ARCHIVE_TOMBSTONE_COLLECTION,
    archives: ARCHIVE_COLLECTION,
    campaigns: CAMPAIGN_COLLECTION,
    leases: LEASE_COLLECTION,
    projects: PROJECT_COLLECTION,
    receipts: RECEIPT_COLLECTION,
    series: SERIES_COLLECTION,
  }
}

export function getStudioRepository(event: H3Event): { driver: StudioStorageDriver, repository: StudioRepository } {
  const driver = getStorageDriver(event)
  const controls = driver === 'cloudbase' ? createCloudbaseControlRepository(event) : createMemoryControlRepository()
  return { driver, repository: createStudioRepository(event, controls) }
}
