export const WORKSPACE_COLLECTION = 'studio_campaign_workspaces'

export interface CloudbaseWorkspaceReadResult {
  code?: string | number
  data: unknown[]
  message?: string
}

export interface CloudbaseWorkspaceWriteResult {
  code?: string | number
  message?: string
}

export interface CloudbaseWorkspaceQuery {
  get: () => Promise<CloudbaseWorkspaceReadResult>
  limit: (size: number) => CloudbaseWorkspaceQuery
  orderBy: (field: string, direction: 'asc' | 'desc') => CloudbaseWorkspaceQuery
  where: (filter: Record<string, unknown>) => CloudbaseWorkspaceQuery
}

export interface CloudbaseWorkspaceCollection extends CloudbaseWorkspaceQuery {
  add: (document: Record<string, unknown>) => Promise<CloudbaseWorkspaceWriteResult>
}

export interface CloudbaseWorkspaceDatabase {
  collection: (name: string) => CloudbaseWorkspaceCollection
}
