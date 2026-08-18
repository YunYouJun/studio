import type { CampaignContentRef, CampaignWorkspaceRevision } from '@yunyoujun/studio-core'
import type { CampaignWorkspaceCheckpoint, CampaignWorkspaceStore } from './campaign-workspace-store'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'
import process from 'node:process'
import { createError } from 'h3'
import { LocalGitWorkspaceStore } from './local-git-workspace'

interface LocalWorkspaceConnectionState {
  repositoryPath: string
  schemaVersion: 1
}

interface ConnectedLocalWorkspaceOptions {
  branch: string
  defaultRepositoryPath: string
  statePath: string
}

const cachedConnections = new Map<string, LocalWorkspaceConnectionState>()

async function readConnection(statePath: string): Promise<LocalWorkspaceConnectionState | undefined> {
  const cachedConnection = cachedConnections.get(statePath)
  if (cachedConnection)
    return cachedConnection
  try {
    const value = JSON.parse(await readFile(statePath, 'utf8')) as Partial<LocalWorkspaceConnectionState>
    if (value.schemaVersion !== 1 || typeof value.repositoryPath !== 'string' || !isAbsolute(value.repositoryPath))
      throw new TypeError('Local workspace connection file is invalid')
    const connection: LocalWorkspaceConnectionState = { repositoryPath: resolve(value.repositoryPath), schemaVersion: 1 }
    cachedConnections.set(statePath, connection)
    return connection
  }
  catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
      return undefined
    throw createError({ cause: error, statusCode: 500, statusMessage: 'Local workspace connection could not be read' })
  }
}

export async function connectLocalWorkspaceRepository(
  statePath: string,
  repositoryPath: string,
  branch: string,
  validate?: (store: LocalGitWorkspaceStore) => Promise<void>,
): Promise<LocalGitWorkspaceStore> {
  if (!isAbsolute(repositoryPath))
    throw createError({ statusCode: 400, statusMessage: 'Local Git repository path must be absolute' })
  const normalizedPath = resolve(repositoryPath)
  const store = new LocalGitWorkspaceStore({ branch, repositoryPath: normalizedPath })
  await store.getSyncStatus()
  await validate?.(store)
  const state: LocalWorkspaceConnectionState = { repositoryPath: normalizedPath, schemaVersion: 1 }
  await mkdir(dirname(statePath), { recursive: true })
  const temporary = `${statePath}.studio-tmp-${process.pid}`
  await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  await rename(temporary, statePath)
  cachedConnections.set(statePath, state)
  return store
}

export async function resolveLocalWorkspaceRepository(
  options: ConnectedLocalWorkspaceOptions,
): Promise<LocalGitWorkspaceStore> {
  const connection = await readConnection(options.statePath)
  return new LocalGitWorkspaceStore({
    branch: options.branch,
    repositoryPath: connection?.repositoryPath ?? options.defaultRepositoryPath,
  })
}

export class ConnectedLocalWorkspaceStore implements CampaignWorkspaceStore {
  constructor(private readonly options: ConnectedLocalWorkspaceOptions) {}

  async checkpoint(input: CampaignWorkspaceCheckpoint): Promise<CampaignWorkspaceRevision> {
    return (await resolveLocalWorkspaceRepository(this.options)).checkpoint(input)
  }

  async read(ownerUid: string, contentRef: CampaignContentRef): Promise<CampaignWorkspaceRevision> {
    return (await resolveLocalWorkspaceRepository(this.options)).read(ownerUid, contentRef)
  }

  async readHead(ownerUid: string, campaignId: string): Promise<CampaignWorkspaceRevision> {
    return (await resolveLocalWorkspaceRepository(this.options)).readHead(ownerUid, campaignId)
  }
}
