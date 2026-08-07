import type {
  Campaign,
  StudioReceipt,
  StudioStorageDriver,
} from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import process from 'node:process'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { campaignSchema } from './studio-schemas'

const CAMPAIGN_COLLECTION = 'studio_campaigns'
const RECEIPT_COLLECTION = 'studio_receipts'

interface StoredCampaign extends Campaign {
  ownerUid: string
}

interface StoredReceipt extends StudioReceipt {
  ownerUid: string
}

interface StudioRepository {
  createCampaign: (ownerUid: string, campaign: Campaign) => Promise<Campaign>
  createReceipt: (ownerUid: string, receipt: StudioReceipt) => Promise<StudioReceipt>
  getCampaign: (ownerUid: string, campaignId: string) => Promise<Campaign | undefined>
  listCampaigns: (ownerUid: string) => Promise<Campaign[]>
  listReceipts: (ownerUid: string, limit?: number) => Promise<StudioReceipt[]>
  updateCampaign: (
    ownerUid: string,
    campaignId: string,
    expectedRevision: number,
    update: Partial<Pick<Campaign, 'assets' | 'nextAction' | 'publications' | 'stage'>>,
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

  return {
    async createCampaign(ownerUid, campaign) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      if (campaigns.some(item => item.id === campaign.id)) {
        throw createError({ statusCode: 409, statusMessage: 'Campaign already exists' })
      }
      await storage.setItem(campaignsKey(ownerUid), [campaign, ...campaigns])
      return campaign
    },
    async createReceipt(ownerUid, receipt) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      await storage.setItem(receiptsKey(ownerUid), [receipt, ...receipts].slice(0, 200))
      return receipt
    },
    async getCampaign(ownerUid, campaignId) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      return campaigns.find(campaign => campaign.id === campaignId)
    },
    async listCampaigns(ownerUid) {
      const campaigns = await storage.getItem<Campaign[]>(campaignsKey(ownerUid)) ?? []
      return [...campaigns].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    },
    async listReceipts(ownerUid, limit = 30) {
      const receipts = await storage.getItem<StudioReceipt[]>(receiptsKey(ownerUid)) ?? []
      return receipts.slice(0, limit).map(normalizeStudioReceipt)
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
    async createReceipt(ownerUid, receipt) {
      const database = await databasePromise
      const result = await database.collection(RECEIPT_COLLECTION).add({ ...receipt, ownerUid })
      if (result.code) {
        throw createError({ statusCode: 502, statusMessage: result.message || 'Receipt could not be saved' })
      }
      return receipt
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

export function getStudioCollections(): { campaigns: string, receipts: string } {
  return { campaigns: CAMPAIGN_COLLECTION, receipts: RECEIPT_COLLECTION }
}

export function getStudioRepository(event: H3Event): { driver: StudioStorageDriver, repository: StudioRepository } {
  const driver = getStorageDriver(event)
  return {
    driver,
    repository: driver === 'cloudbase' ? createCloudbaseRepository(event) : createMemoryRepository(),
  }
}
