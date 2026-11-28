import type { CampaignContentDriver } from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import type { CampaignWorkspaceStore } from './campaign-workspace-store'
import { createError } from 'h3'
import { useStorage } from 'nitropack/runtime'
import { useRuntimeConfig } from '#imports'
import { createStorageCampaignWorkspaceStore } from './memory-workspace'

export interface ResolvedCampaignWorkspaceStore {
  driver: CampaignContentDriver
  store: CampaignWorkspaceStore
}

function contentDriver(event: H3Event): CampaignContentDriver {
  const config = useRuntimeConfig(event)
  const storageDriver = String(config.studioStorageDriver || '')
  const value = String(config.studioContentDriver || storageDriver || 'local')
  if (value !== 'local' && value !== 'memory')
    throw createError({ statusCode: 503, statusMessage: `Studio content driver "${value}" is invalid; use "local" or "memory"` })
  return value
}

export function getCampaignWorkspaceStore(event: H3Event): ResolvedCampaignWorkspaceStore {
  return {
    driver: contentDriver(event),
    store: createStorageCampaignWorkspaceStore(useStorage('studio')),
  }
}
