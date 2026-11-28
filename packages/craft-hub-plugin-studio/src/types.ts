import type { Buffer } from 'node:buffer'
import process from 'node:process'

export const STUDIO_CRAFT_HUB_PLUGIN_ID = '@yunyoujun/craft-hub-plugin-studio'
export const STUDIO_CRAFT_HUB_PLUGIN_NAME = 'YunYouJun Studio'
export const STUDIO_CRAFT_HUB_PLUGIN_VERSION = '0.1.0'
export const STUDIO_DOCUMENT_PROVIDER_ID = 'studio-documents'
export const STUDIO_NOTES_SPACE_ID = 'studio-notes'
export const STUDIO_DOCS_SPACE_ID = 'studio-docs'
export const STUDIO_INTEGRATION_PROVIDER_ID = 'studio'
export const STUDIO_PLANNING_INTEGRATION_ID = 'studio-planning'
export const STUDIO_PLANNING_VIEW_ID = 'overview'
export const STUDIO_WORKBENCH_ID = 'studio'

export type DocumentSpaceKind = 'local' | 'plugin'
export type DocumentNodeKind = 'document' | 'folder' | 'bundle'
export type DocumentPropertyValue = string | number | boolean | string[]

export interface DocumentSpaceCapabilities {
  create: boolean
  write: boolean
  delete: boolean
  move: boolean
  snapshot: boolean
  resolveAsset: boolean
}

export interface DocumentSpace {
  id: string
  title: string
  description?: string
  icon?: string
  rootPath?: string
  readOnly?: boolean
  providerId: string
  kind: DocumentSpaceKind
  capabilities: DocumentSpaceCapabilities
}

export interface DocumentNode {
  path: string
  name: string
  title: string
  kind: DocumentNodeKind
  icon?: string
  cover?: string
  summary?: string
  status?: string
  tags?: string[]
  updatedAt?: string
  childCount?: number
  primaryDocumentPath?: string
  properties?: Record<string, DocumentPropertyValue>
}

export interface DocumentCard {
  path: string
  title: string
  summary?: string
  icon?: string
  cover?: string
  kind: 'document' | 'bundle'
  status?: string
  updatedAt?: string
}

export interface DocumentBreadcrumb {
  path: string
  title: string
}

export interface DocumentRecord {
  spaceId: string
  path: string
  title: string
  frontmatter: Record<string, unknown>
  markdown: string
  rawContent: string
  revision: string
  updatedAt: string
  readOnly?: boolean
  cards: DocumentCard[]
  breadcrumbs: DocumentBreadcrumb[]
  folderPath?: string
}

export interface DocumentWriteInput {
  markdown: string
  frontmatter?: Record<string, unknown>
  expectedRevision?: string
}

export type DocumentWriteResult
  = | { status: 'saved', document: DocumentRecord }
    | { status: 'conflict', current: DocumentRecord, message: string }

export interface DocumentCreateInput {
  parentPath?: string
  name: string
  title?: string
  kind?: 'document' | 'bundle'
  markdown?: string
  frontmatter?: Record<string, unknown>
}

export interface DocumentMoveInput {
  fromPath: string
  toPath: string
}

export type DocumentAssetResult
  = | { content: Buffer, mimeType: string, sha256: string, filename: string }
    | { redirectUrl: string, mimeType?: string }

export interface DocumentSpaceChangeEvent {
  spaceId: string
  paths: string[]
}

export interface DocumentSpaceProvider {
  readonly id: string
  listSpaces: () => Promise<DocumentSpace[]>
  listNodes: (spaceId: string, parentPath?: string) => Promise<DocumentNode[]>
  readDocument: (spaceId: string, docPath: string) => Promise<DocumentRecord>
  writeDocument?: (spaceId: string, docPath: string, input: DocumentWriteInput) => Promise<DocumentWriteResult>
  createDocument?: (spaceId: string, input: DocumentCreateInput) => Promise<DocumentRecord>
  moveDocument?: (spaceId: string, input: DocumentMoveInput) => Promise<DocumentRecord>
  deleteDocument?: (spaceId: string, docPath: string) => Promise<void>
  openOrCreateDailyNote?: (spaceId: string, date: string) => Promise<DocumentRecord>
  resolveAsset?: (spaceId: string, assetPath: string) => Promise<DocumentAssetResult>
  subscribe?: (listener: (event: DocumentSpaceChangeEvent) => void) => () => void
  close?: () => Promise<void>
}

export type IntegrationEffect = 'local-read' | 'local-write' | 'remote-read' | 'remote-write'
export type IntegrationConfirmation = 'never' | 'risk-based' | 'always'
export type IntegrationOperation
  = | 'connection.status'
    | 'connection.update'
    | 'work-items.get'
    | 'work-items.search'
    | 'work-items.list'
    | 'work-items.create'

export interface IntegrationProviderContext {
  integrationId?: string
  hostEnvironment?: 'local' | 'hosted'
  projects?: Array<{ id: string, name: string, path: string, trust: 'trusted' | 'untrusted' }>
  confirmed?: boolean
  callbackUrl?: string
  locale?: 'en' | 'zh-CN'
  projectId?: string
  projectPath?: string
}

export interface IntegrationConnectionForm {
  id: string
  title: string
  description?: string
  submitLabel: string
  fields: Array<{
    id: string
    label: string
    type: 'text' | 'password'
    required?: boolean
    value?: string
    placeholder?: string
  }>
}

export interface IntegrationConnectionStatus {
  session?: {
    cacheKey?: string
    expiresAt?: string
    renewal?: 'automatic' | 'unavailable' | 'failed'
    renewalExpiresAt?: string
    cacheReads?: boolean
  }
  connected: boolean
  capabilities?: { create?: boolean }
  accountLabel?: string
  message?: string
  forms?: IntegrationConnectionForm[]
  links?: Array<{ title: string, url: string }>
}

export interface WorkItemSourceRef {
  providerId: string
  instanceId: string
  accountId: string
  containerId: string
  kind: string
  itemId: string
}

export interface WorkItemPersonalMembership {
  accountId: string
  relation: 'owned' | 'assigned' | 'unknown'
}

export interface WorkItemDueDate {
  dateTime: string
  timeZone: string
  precision?: 'date' | 'datetime'
}

export interface IntegrationEntity {
  id: string
  sourceRef?: WorkItemSourceRef
  personalMembership?: WorkItemPersonalMembership
  dueDate?: WorkItemDueDate
  updatedAt?: string
  title: string
  icon?: string
  url?: string
  status?: string
  archived?: boolean
  statusLabel?: string
  statusCategory?: 'open' | 'planning' | 'active' | 'testing' | 'review' | 'releasing' | 'resolved' | 'done' | 'closed' | 'cancelled' | 'unknown'
  priority?: { label: string, tone?: 'danger' | 'warning' | 'success' | 'info' | 'neutral' }
  important?: boolean
  project?: { id: string, title: string }
  type?: { id: string, title: string }
  description?: string
  metadata?: Record<string, string | number | boolean | null>
  details?: Array<{ label: string, value: string, sourcePath?: string }>
}

export interface IntegrationEntityQuery {
  keyword?: string
  limit?: number
  cursor?: string
  [key: string]: unknown
}

export interface IntegrationEntityPage {
  cache?: { reason: 'preview' | 'offline' | 'authorization', readOnly: true }
  items: IntegrationEntity[]
  collections?: Array<{ id: string, title: string }>
  currentUser?: { id: string, label?: string }
  nextCursor?: string
  coverage?: 'complete' | 'partial'
  fetchedAt?: string
}

export interface WorkItemIntegrationAdapter {
  create?: (context: IntegrationProviderContext, input: Record<string, unknown>) => Promise<IntegrationEntity>
  get?: (context: IntegrationProviderContext, input: Record<string, unknown>) => Promise<IntegrationEntity>
  search: (context: IntegrationProviderContext, query: IntegrationEntityQuery) => Promise<IntegrationEntityPage>
  list: (context: IntegrationProviderContext, query: IntegrationEntityQuery) => Promise<IntegrationEntityPage>
}

export interface IntegrationProvider {
  id: string
  apiVersion: string
  connectionStatus: (context: IntegrationProviderContext) => Promise<IntegrationConnectionStatus>
  connection?: {
    update: (context: IntegrationProviderContext, input: Record<string, unknown>) => Promise<IntegrationConnectionStatus>
  }
  workItems?: WorkItemIntegrationAdapter
}

export interface IntegrationViewBlock {
  id: string
  type: 'connection-status' | 'entity-search' | 'entity-list' | 'action-form' | 'resource-browser' | 'configuration-manager' | 'document-space'
  title?: string
  description?: string
  actionId?: string
  spaceId?: string
  rootPath?: string
  collapsible?: boolean
  requiresProject?: boolean
  statusFilter?: 'active' | 'all'
  assigneeFilter?: 'current-user' | 'all'
  fields?: Array<{
    id: string
    label: string
    type: 'text' | 'textarea' | 'number' | 'string-list' | 'select' | 'checkbox'
    required?: boolean
    value?: string | number | boolean
    options?: Array<{ label: string, value: string }>
    suggestions?: Array<{ label: string, value: string }>
    placeholder?: string
  }>
}

export interface IntegrationContribution {
  id: string
  translations?: Record<string, Record<string, string>>
  provider: {
    id: string
    requires: string
  }
  actions: Array<{
    id: string
    title: string
    description?: string
    operation: IntegrationOperation
    effect: IntegrationEffect
    confirmation?: IntegrationConfirmation
  }>
  views: Array<{
    id: string
    title: string
    icon: string
    placement: 'primary-sidebar'
    showInSidebar?: boolean
    order?: number
    scope: 'global' | 'project' | 'global-and-project'
    rendering?: 'native' | 'web'
    blocks: IntegrationViewBlock[]
  }>
}

export type LocalizedWorkbenchText = string | ({ default: string } & Record<string, string>)

export type WorkbenchViewReference
  = | {
    type: 'integration'
    plugin: string
    integration: string
    view: string
    group?: LocalizedWorkbenchText
  }
  | {
    type: 'navigation'
    plugin: string
    panel: string
    group?: LocalizedWorkbenchText
  }
  | {
    type: 'host'
    view: 'work-items' | 'projects' | 'document-spaces'
    group?: LocalizedWorkbenchText
    integrations?: string[]
  }

export interface WorkbenchContribution {
  id: string
  title: LocalizedWorkbenchText
  description?: LocalizedWorkbenchText
  icon?: string
  order?: number
  views: WorkbenchViewReference[]
}

export interface CraftHubPlugin {
  id: string
  name?: string
  version?: string
  documentSpaceProviders?: DocumentSpaceProvider[]
  integrationProviders?: IntegrationProvider[]
  integrations?: IntegrationContribution[]
  workbenches?: WorkbenchContribution[]
}

export interface StudioPluginOptions {
  /** Root directory of the YunYouJun Studio repository. */
  studioRoot?: string
  /** Directory backing the local Studio creative notes document space. */
  notesDir?: string
  /** Directory backing the read-only Studio documentation space. */
  docsDir?: string
  /** Include the read-only Studio docs space when docsDir exists (default true). */
  includeDocsSpace?: boolean
  /** Studio HTTP API base origin (e.g. https://studio.yunle.fun or http://localhost:3000). */
  apiOrigin?: string
  /** Scoped Studio automation bearer token (`NUXT_STUDIO_AUTOMATION_TOKEN`). */
  automationToken?: string
  /** Local file storing updated API connection settings (`0o600`). */
  connectionConfigPath?: string
  /** Optional custom fetch implementation for testing. */
  fetch?: typeof fetch
  /** Environment variables override (defaults to `process.env`). */
  env?: NodeJS.ProcessEnv
}

/** Error raised by Studio document space operations with an HTTP status code. */
export class StudioDocumentSpaceError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
    this.name = 'StudioDocumentSpaceError'
  }
}

export function defaultProcessEnv(options?: StudioPluginOptions): NodeJS.ProcessEnv {
  return options?.env ?? process.env
}
