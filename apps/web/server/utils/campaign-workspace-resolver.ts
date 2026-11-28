import type { CampaignContentDriver } from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import type { CampaignWorkspaceStore } from './campaign-workspace-store'
import type { CloudbaseWorkspaceDatabase } from './cloudbase-workspace-types'
import process from 'node:process'
import { createError } from 'h3'
import { useStorage } from 'nitropack/runtime'
import { useRuntimeConfig } from '#imports'
import { createCloudbaseDatabase } from './cloudbase-database'
import { CloudBaseCampaignWorkspaceStore } from './cloudbase-workspace'
import { createStorageCampaignWorkspaceStore } from './memory-workspace'

export interface ResolvedCampaignWorkspaceStore {
  driver: CampaignContentDriver
  store: CampaignWorkspaceStore
}

function contentDriver(event: H3Event): CampaignContentDriver {
  const config = useRuntimeConfig(event)
  const storageDriver = String(config.studioStorageDriver || '')
  const value = String(config.studioContentDriver || storageDriver || '')
  if (value !== 'cloudbase' && value !== 'memory')
    throw createError({ statusCode: 503, statusMessage: `Studio content driver "${value}" is invalid; use "cloudbase" or "memory"` })
  if (value === 'memory' && process.env.NODE_ENV === 'production')
    throw createError({ statusCode: 503, statusMessage: 'Studio memory content driver is disabled in production' })
  if (storageDriver === 'cloudbase' && value === 'memory')
    throw createError({ statusCode: 503, statusMessage: 'CloudBase control storage cannot use memory workspace snapshots; set NUXT_STUDIO_CONTENT_DRIVER=cloudbase' })
  return value
}

export function getCampaignWorkspaceStore(event: H3Event): ResolvedCampaignWorkspaceStore {
  const config = useRuntimeConfig(event)
  const driver = contentDriver(event)
  if (driver === 'memory')
    return { driver, store: createStorageCampaignWorkspaceStore(useStorage('studio')) }

  const environment = String(config.studioCloudbaseEnvId || '')
  if (!environment)
    throw createError({ statusCode: 503, statusMessage: 'Studio CloudBase environment is not configured' })
  return {
    driver,
    store: new CloudBaseCampaignWorkspaceStore(createCloudbaseDatabase(environment) as Promise<unknown> as Promise<CloudbaseWorkspaceDatabase>),
  }
}
