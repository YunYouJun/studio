import type { CloudbaseWorkspaceDatabase } from '../../apps/web/server/utils/cloudbase-workspace-types'

export interface StoredDocument extends Record<string, unknown> {
  _id: string
  ownerUid: string
}

export interface DatabaseResult {
  code?: string | number
  data: StoredDocument[]
  message?: string
  updated?: number
}

export interface DatabaseQuery {
  get: () => Promise<DatabaseResult>
  limit: (size: number) => DatabaseQuery
  orderBy: (field: string, direction: 'asc' | 'desc') => DatabaseQuery
  skip: (offset: number) => DatabaseQuery
  update: (value: Record<string, unknown>) => Promise<DatabaseResult>
  where: (query: Record<string, unknown>) => DatabaseQuery
}

export interface MigrationDatabase extends CloudbaseWorkspaceDatabase {
  collection: (name: string) => DatabaseQuery & {
    add: (document: Record<string, unknown>) => Promise<{ code?: string | number, message?: string }>
  }
}

export type GitRunner = (args: string[]) => Promise<string>

export interface BackfillOptions {
  apply?: boolean
  backupDirectory?: string
  environment: string
  ownerUid: string
  repositoryPath?: string
  verifyOnly?: boolean
}

export interface LocalBackfillOptions {
  apply?: boolean
  backupDirectory?: string
  controlDirectory?: string
  onAfterCheckpoint?: (item: { campaignId: string, ownerUid: string }) => Promise<void> | void
  repositoryPath?: string
  verifyOnly?: boolean
}
