import type {
  Campaign,
  ContentSeries,
  StudioProject,
  StudioReceipt,
  StudioStorageDriver,
} from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import process from 'node:process'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { campaignSchema, contentSeriesSchema, studioProjectSchema } from './studio-schemas'

const CAMPAIGN_COLLECTION = 'studio_campaigns'
const RECEIPT_COLLECTION = 'studio_receipts'
const PROJECT_COLLECTION = 'studio_projects'
const SERIES_COLLECTION = 'studio_series'

interface StoredCampaign extends Campaign {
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

export interface StudioRepository {
  createCampaign: (ownerUid: string, campaign: Campaign) => Promise<Campaign>
  createProject: (ownerUid: string, project: StudioProject) => Promise<StudioProject>
  createReceipt: (ownerUid: string, receipt: StudioReceipt) => Promise<StudioReceipt>
  createSeries: (ownerUid: string, series: ContentSeries) => Promise<ContentSeries>
  getCampaign: (ownerUid: string, campaignId: string) => Promise<Campaign | undefined>
  getProject: (ownerUid: string, projectId: string) => Promise<StudioProject | undefined>
  getReceiptByInvocationId: (ownerUid: string, invocationId: string) => Promise<StudioReceipt | undefined>
  getSeries: (ownerUid: string, seriesId: string) => Promise<ContentSeries | undefined>
  listCampaigns: (ownerUid: string) => Promise<Campaign[]>
  listProjects: (ownerUid: string) => Promise<StudioProject[]>
  listReceipts: (ownerUid: string, limit?: number) => Promise<StudioReceipt[]>
  listSeries: (ownerUid: string) => Promise<ContentSeries[]>
  updateCampaign: (
    ownerUid: string,
    campaignId: string,
    expectedRevision: number,
    update: CampaignUpdate,
  ) => Promise<Campaign>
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
  const campaignsKey = (ownerUid: string) => `campaigns:${ownerUid}`
  const receiptsKey = (ownerUid: string) => `receipts:${ownerUid}`
  const projectsKey = (ownerUid: string) => `projects:${ownerUid}`
  const seriesKey = (ownerUid: string) => `series:${ownerUid}`

  return {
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
    async getCampaign(ownerUid, campaignId) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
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
    async listCampaigns(ownerUid) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      return [...campaigns].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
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
    async createCampaign(ownerUid, campaign) {
      const database = await databasePromise
      const result = await database.collection(CAMPAIGN_COLLECTION).add({ ...campaign, ownerUid })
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
    async getCampaign(ownerUid, campaignId) {
      const database = await databasePromise
      const result = await database.collection(CAMPAIGN_COLLECTION)
        .where({ id: campaignId, ownerUid })
        .limit(1)
        .get()
      const document = result.data[0] as StoredCampaign | undefined
      return document ? campaignSchema.parse(stripOwner(document)) : undefined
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
      const result = await database.collection(CAMPAIGN_COLLECTION)
        .where({ ownerUid })
        .orderBy('updatedAt', 'desc')
        .limit(100)
        .get()
      return result.data.map((document: unknown) => {
        return campaignSchema.parse(stripOwner(document as StoredCampaign))
      })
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
    async updateCampaign(ownerUid, campaignId, expectedRevision, update) {
      const database = await databasePromise
      const now = new Date().toISOString()
      const result = await database.collection(CAMPAIGN_COLLECTION)
        .where({ id: campaignId, ownerUid, revision: expectedRevision })
        .update({
          ...update,
          revision: expectedRevision + 1,
          updatedAt: now,
        })
      if (result.code) {
        throw createError({ statusCode: 502, statusMessage: result.message || 'Campaign could not be updated' })
      }
      if (result.updated !== 1) {
        const current = await this.getCampaign(ownerUid, campaignId)
        if (!current)
          throw createError({ statusCode: 404, statusMessage: 'Campaign was not found' })
        throw createError({ statusCode: 409, statusMessage: 'Campaign changed in another session' })
      }

      const campaign = await this.getCampaign(ownerUid, campaignId)
      if (!campaign)
        throw createError({ statusCode: 404, statusMessage: 'Campaign was not found after update' })
      return campaign
    },
  }
}

export function getStudioCollections(): { campaigns: string, projects: string, receipts: string, series: string } {
  return { campaigns: CAMPAIGN_COLLECTION, projects: PROJECT_COLLECTION, receipts: RECEIPT_COLLECTION, series: SERIES_COLLECTION }
}

export function getStudioRepository(event: H3Event): { driver: StudioStorageDriver, repository: StudioRepository } {
  const driver = getStorageDriver(event)
  return {
    driver,
    repository: driver === 'cloudbase' ? createCloudbaseRepository(event) : createMemoryRepository(),
  }
}
