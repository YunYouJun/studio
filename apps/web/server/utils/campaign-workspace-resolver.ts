import type { CampaignContentDriver } from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import type { CampaignWorkspaceStore } from './campaign-workspace-store'
import type { LocalGitWorkspaceStore } from './local-git-workspace'
import process from 'node:process'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { GitHubAppClient } from './github-app-client'
import { GitHubWorkspaceStore } from './github-workspace'
import { ConnectedLocalWorkspaceStore, resolveLocalWorkspaceRepository } from './local-workspace-connection'
import { memoryCampaignWorkspaceStore } from './memory-workspace'

const githubClientCache = new Map<string, GitHubAppClient>()

export interface ResolvedCampaignWorkspaceStore {
  driver: CampaignContentDriver
  store: CampaignWorkspaceStore
}

function localOptions(event: H3Event): { branch: string, defaultRepositoryPath: string, statePath: string } {
  const config = useRuntimeConfig(event)
  const defaultRepositoryPath = String(config.studioContentRepositoryPath || '')
  const statePath = String(config.studioContentConnectionStatePath || '')
  if (!defaultRepositoryPath || !statePath)
    throw createError({ statusCode: 503, statusMessage: 'Studio local content repository is not configured' })
  return {
    branch: String(config.studioContentBranch || 'main'),
    defaultRepositoryPath,
    statePath,
  }
}

function contentDriver(event: H3Event): CampaignContentDriver {
  const value = String(useRuntimeConfig(event).studioContentDriver || '')
  if (value !== 'github' && value !== 'local' && value !== 'memory')
    throw createError({ statusCode: 503, statusMessage: 'Studio content driver is invalid' })
  if ((value === 'local' || value === 'memory') && process.env.NODE_ENV === 'production')
    throw createError({ statusCode: 503, statusMessage: `Studio ${value} content driver is disabled in production` })
  return value
}

export function getCampaignWorkspaceStore(event: H3Event): ResolvedCampaignWorkspaceStore {
  const config = useRuntimeConfig(event)
  const driver = contentDriver(event)
  if (driver === 'memory')
    return { driver, store: memoryCampaignWorkspaceStore }
  if (driver === 'local') {
    return {
      driver,
      store: new ConnectedLocalWorkspaceStore(localOptions(event)),
    }
  }

  const appId = String(config.studioGithubAppId || '')
  const installationId = String(config.studioGithubInstallationId || '')
  const privateKeyParts = `${String(config.studioGithubPrivateKeyPart1 || '')}${String(config.studioGithubPrivateKeyPart2 || '')}`
  const privateKey = privateKeyParts || String(config.studioGithubPrivateKey || '')
  const repository = String(config.studioContentRepository || '')
  if (!appId || !installationId || !privateKey || !repository) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Studio GitHub content connection is not configured',
    })
  }
  const clientKey = `${appId}:${installationId}`
  let client = githubClientCache.get(clientKey)
  if (!client) {
    client = new GitHubAppClient({ appId, installationId, privateKey })
    githubClientCache.set(clientKey, client)
  }
  return {
    driver,
    store: new GitHubWorkspaceStore({
      branch: String(config.studioContentBranch || 'main'),
      client,
      repository,
    }),
  }
}

export async function getLocalGitWorkspaceStore(event: H3Event): Promise<LocalGitWorkspaceStore> {
  const resolved = getCampaignWorkspaceStore(event)
  if (resolved.driver !== 'local')
    throw createError({ statusCode: 400, statusMessage: 'Git sync controls are available only for a local content repository' })
  return resolveLocalWorkspaceRepository(localOptions(event))
}
