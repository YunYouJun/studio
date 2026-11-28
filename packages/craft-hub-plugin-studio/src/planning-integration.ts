import type {
  IntegrationConnectionForm,
  IntegrationConnectionStatus,
  IntegrationContribution,
  IntegrationEntity,
  IntegrationEntityPage,
  IntegrationEntityQuery,
  IntegrationProvider,
  IntegrationProviderContext,
  StudioPluginOptions,
} from './types.js'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { resolveStudioNotesDir } from './document-space-provider.js'
import {
  defaultProcessEnv,
  STUDIO_INTEGRATION_PROVIDER_ID,
  STUDIO_NOTES_SPACE_ID,
  STUDIO_PLANNING_INTEGRATION_ID,
  STUDIO_PLANNING_VIEW_ID,
} from './types.js'

interface StudioConnectionConfig {
  schemaVersion: 1
  apiOrigin: string
  automationToken: string
}

interface StudioPlanningCampaignDto {
  id: string
  title: string
  projectId: string
  projectTitle?: string
  projectUrl?: string
  promotionReason?: string
  queueRank?: number | null
  revision?: number
  seriesId?: string | null
  stage: 'candidate' | 'queued'
  targetDate?: string | null
  createdAt?: string
  updatedAt?: string
}

interface StudioPlanningResponseDto {
  candidates?: StudioPlanningCampaignDto[]
  queue?: StudioPlanningCampaignDto[]
  projects?: Array<{ id: string, title: string, canonicalUrl?: string }>
  series?: Array<{ id: string, title: string }>
}

interface StudioCampaignCreateResponseDto {
  campaign?: StudioPlanningCampaignDto
  project?: { id: string, title: string, canonicalUrl?: string }
  replayed?: boolean
}

const REQUEST_TIMEOUT_MS = 8_000

export const STUDIO_PLANNING_INTEGRATION: IntegrationContribution = {
  id: STUDIO_PLANNING_INTEGRATION_ID,
  provider: {
    id: STUDIO_INTEGRATION_PROVIDER_ID,
    requires: '^1.0.0',
  },
  translations: {
    'zh-CN': {
      'Studio Planning': 'Studio 排期与创作',
      'Studio API Connection': 'Studio API 连接',
      'Planning Queue & Candidates': '排期队列与候选选题',
      'Add Campaign Candidate': '添加到候选池',
      'Studio Creative Notes': 'Studio 创作笔记',
      'Connection status': '连接状态',
      'Connect Studio API': '配置 Studio API 连接',
      'Planning queue & candidates': '排期队列与候选选题',
      'Load queued campaigns and candidates from Studio planning API': '从 Studio 排期接口拉取当前排期与候选选题',
      'Search planning campaigns': '搜索排期与候选选题',
      'Add campaign candidate': '新增候选选题',
      'Create a candidate campaign in Studio planning pool': '向 Studio 候选池提交一条新的宣传候选选题',
      'Campaign Title': '选题 / 期数标题',
      'Project Name': '关联项目名称',
      'Project URL': '项目链接',
      'Promotion Reason': '推荐 / 立项理由',
      'Target Date (YYYY-MM-DD)': '预期日期 (YYYY-MM-DD)',
      'e.g. Craft Hub Local-First Walkthrough': '例如：Craft Hub 本地优先写作体验演示',
      'e.g. craft-hub': '例如：craft-hub',
      'https://github.com/YunYouJun/craft-hub': 'https://github.com/YunYouJun/craft-hub',
      'Why this campaign matters now': '简述本期的选题切入点或制作契机',
      'Optional, e.g. 2026-12-05': '可选，例如 2026-12-05',
    },
  },
  actions: [
    {
      id: 'connection-status',
      title: 'Connection status',
      operation: 'connection.status',
      effect: 'remote-read',
      confirmation: 'never',
    },
    {
      id: 'update-connection',
      title: 'Connect Studio API',
      operation: 'connection.update',
      effect: 'local-write',
      confirmation: 'risk-based',
    },
    {
      id: 'list-planning',
      title: 'Planning queue & candidates',
      description: 'Load queued campaigns and candidates from Studio planning API',
      operation: 'work-items.list',
      effect: 'remote-read',
      confirmation: 'never',
    },
    {
      id: 'search-planning',
      title: 'Search planning campaigns',
      operation: 'work-items.search',
      effect: 'remote-read',
      confirmation: 'never',
    },
    {
      id: 'create-candidate',
      title: 'Add campaign candidate',
      description: 'Create a candidate campaign in Studio planning pool',
      operation: 'work-items.create',
      effect: 'remote-write',
      confirmation: 'always',
    },
  ],
  views: [
    {
      id: STUDIO_PLANNING_VIEW_ID,
      title: 'Studio Planning',
      icon: 'builtin:list',
      placement: 'primary-sidebar',
      showInSidebar: false,
      scope: 'global',
      blocks: [
        {
          id: 'connection',
          type: 'connection-status',
          title: 'Studio API Connection',
          actionId: 'connection-status',
        },
        {
          id: 'planning-queue',
          type: 'entity-list',
          title: 'Planning Queue & Candidates',
          actionId: 'list-planning',
          statusFilter: 'active',
        },
        {
          id: 'add-candidate',
          type: 'action-form',
          title: 'Add Campaign Candidate',
          actionId: 'create-candidate',
          collapsible: true,
          fields: [
            {
              id: 'title',
              label: 'Campaign Title',
              type: 'text',
              required: true,
              placeholder: 'e.g. Craft Hub Local-First Walkthrough',
            },
            {
              id: 'projectTitle',
              label: 'Project Name',
              type: 'text',
              required: true,
              placeholder: 'e.g. craft-hub',
            },
            {
              id: 'projectUrl',
              label: 'Project URL',
              type: 'text',
              required: true,
              placeholder: 'https://github.com/YunYouJun/craft-hub',
            },
            {
              id: 'promotionReason',
              label: 'Promotion Reason',
              type: 'textarea',
              required: true,
              placeholder: 'Why this campaign matters now',
            },
            {
              id: 'targetDate',
              label: 'Target Date (YYYY-MM-DD)',
              type: 'text',
              required: false,
              placeholder: 'Optional, e.g. 2026-12-05',
            },
          ],
        },
        {
          id: 'studio-notes-embed',
          type: 'document-space',
          title: 'Studio Creative Notes',
          spaceId: STUDIO_NOTES_SPACE_ID,
        },
      ],
    },
  ],
}

function isZh(context: IntegrationProviderContext): boolean {
  return context.locale === 'zh-CN'
}

function localizeMessage(context: IntegrationProviderContext, zh: string, en: string): string {
  return isZh(context) ? zh : en
}

function containsControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code < 32 || (code >= 127 && code <= 159))
      return true
  }
  return false
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1'
}

/** Validate and normalize the Studio HTTP API origin without retaining embedded credentials. */
export function normalizeStudioApiOrigin(rawOrigin: string): string {
  const trimmed = rawOrigin.trim()
  if (!trimmed)
    throw new Error('Studio API origin is required')
  const url = new URL(trimmed)
  if (url.username || url.password || url.search || url.hash)
    throw new Error('Studio API origin cannot contain credentials, query strings, or fragments')
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopbackHost(url.hostname)))
    throw new Error('Studio API origin must use https:// (or http:// on localhost)')
  const pathname = url.pathname.replace(/\/+$/, '')
  return `${url.origin}${pathname}`
}

function validateToken(rawToken: string): string {
  const trimmed = rawToken.trim()
  if (!trimmed || containsControlCharacters(trimmed))
    throw new Error('Studio automation token must be a single-line non-empty string')
  return trimmed
}

function normalizeIsoInstant(rawValue: string | undefined): string | undefined {
  if (!rawValue)
    return undefined
  const parsed = Date.parse(rawValue)
  if (!Number.isFinite(parsed))
    return undefined
  return new Date(parsed).toISOString()
}

function normalizeHttpUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl)
    return undefined
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:')
      return parsed.href
  }
  catch {
    return undefined
  }
  return undefined
}

async function readSavedConnection(configPath: string): Promise<Partial<StudioConnectionConfig>> {
  try {
    const raw = JSON.parse(await readFile(configPath, 'utf8')) as Partial<StudioConnectionConfig>
    if (!raw || typeof raw !== 'object')
      return {}
    return {
      ...(typeof raw.apiOrigin === 'string' && raw.apiOrigin.trim() ? { apiOrigin: raw.apiOrigin.trim() } : {}),
      ...(typeof raw.automationToken === 'string' && raw.automationToken.trim() ? { automationToken: raw.automationToken.trim() } : {}),
    }
  }
  catch {
    return {}
  }
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const temporary = `${filePath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, content, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, filePath)
  }
  finally {
    await rm(temporary, { force: true })
  }
}

function buildConnectionForm(context: IntegrationProviderContext, currentOrigin?: string): IntegrationConnectionForm {
  return {
    id: 'studio-api-connection',
    title: localizeMessage(context, '配置 Studio 服务端连接', 'Configure Studio API Connection'),
    description: localizeMessage(
      context,
      '填写 Studio Web 地址与 NUXT_STUDIO_AUTOMATION_TOKEN，即可在 Craft Hub 查看排期并提交候选选题。',
      'Provide your Studio Web origin and NUXT_STUDIO_AUTOMATION_TOKEN to view planning items and submit candidates.',
    ),
    submitLabel: localizeMessage(context, '保存并校验连接', 'Save & Verify'),
    fields: [
      {
        id: 'apiOrigin',
        label: localizeMessage(context, 'Studio 地址 (Origin)', 'Studio API Origin'),
        type: 'text',
        required: true,
        ...(currentOrigin ? { value: currentOrigin } : {}),
        placeholder: 'http://localhost:3000 or https://studio.yunle.fun',
      },
      {
        id: 'automationToken',
        label: localizeMessage(context, 'Automation Token', 'Automation Token'),
        type: 'password',
        required: true,
        placeholder: 'NUXT_STUDIO_AUTOMATION_TOKEN',
      },
    ],
  }
}

function accountIdForOrigin(apiOrigin: string): string {
  return new URL(apiOrigin).host
}

function mapCampaignToEntity(
  campaign: StudioPlanningCampaignDto,
  options: {
    apiOrigin: string
    instanceId: string
    accountId: string
    queueIndex?: number
  },
): IntegrationEntity {
  const containerId = campaign.projectId || 'studio'
  const projectTitle = campaign.projectTitle?.trim() || containerId
  const isQueued = campaign.stage === 'queued'
  const updatedAt = normalizeIsoInstant(campaign.updatedAt ?? campaign.createdAt)
  const targetDate = campaign.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(campaign.targetDate)
    ? campaign.targetDate
    : undefined

  return {
    id: campaign.id,
    sourceRef: {
      providerId: STUDIO_INTEGRATION_PROVIDER_ID,
      instanceId: options.instanceId,
      accountId: options.accountId,
      containerId,
      kind: 'campaign',
      itemId: campaign.id,
    },
    personalMembership: {
      accountId: options.accountId,
      relation: 'owned',
    },
    ...(targetDate
      ? {
          dueDate: {
            dateTime: `${targetDate}T00:00:00`,
            timeZone: 'Asia/Shanghai',
            precision: 'date',
          },
        }
      : {}),
    ...(updatedAt ? { updatedAt } : {}),
    title: campaign.title,
    icon: isQueued ? 'builtin:play' : 'builtin:compass',
    url: `${options.apiOrigin}/campaigns/${encodeURIComponent(campaign.id)}`,
    status: campaign.stage,
    archived: false,
    statusLabel: isQueued
      ? (options.queueIndex !== undefined ? `排期 #${options.queueIndex + 1}` : '已排期')
      : '候选池',
    statusCategory: isQueued ? 'planning' : 'open',
    important: isQueued,
    project: {
      id: containerId,
      title: projectTitle,
    },
    type: {
      id: campaign.stage,
      title: isQueued ? 'Queued Campaign' : 'Candidate Campaign',
    },
    ...(campaign.promotionReason?.trim() ? { description: campaign.promotionReason.trim() } : {}),
    metadata: {
      stage: campaign.stage,
      projectId: containerId,
      queueRank: campaign.queueRank ?? null,
      seriesId: campaign.seriesId ?? null,
      targetDate: targetDate ?? null,
      projectUrl: campaign.projectUrl ?? null,
    },
  }
}

/** Create the Studio IntegrationProvider bridging planning queue and candidate creation APIs. */
export function createStudioPlanningIntegrationProvider(options: StudioPluginOptions = {}, defaultRoot = ''): IntegrationProvider {
  const env = defaultProcessEnv(options)
  const configPath = resolve(options.connectionConfigPath ?? join(resolveStudioNotesDir(options, defaultRoot), '.craft-hub-connection.json'))
  const fetchImpl = options.fetch ?? fetch

  async function resolveCredentials(): Promise<{ apiOrigin?: string, token?: string, configError?: string }> {
    const saved = await readSavedConnection(configPath)
    const rawOrigin = options.apiOrigin ?? saved.apiOrigin ?? env.STUDIO_API_ORIGIN
    const rawToken = options.automationToken ?? saved.automationToken ?? env.STUDIO_AUTOMATION_TOKEN ?? env.NUXT_STUDIO_AUTOMATION_TOKEN

    if (!rawOrigin && !rawToken)
      return {}

    let apiOrigin: string | undefined
    if (rawOrigin) {
      try {
        apiOrigin = normalizeStudioApiOrigin(rawOrigin)
      }
      catch (error) {
        return { configError: error instanceof Error ? error.message : String(error) }
      }
    }

    let token: string | undefined
    if (rawToken) {
      try {
        token = validateToken(rawToken)
      }
      catch (error) {
        return { apiOrigin, configError: error instanceof Error ? error.message : String(error) }
      }
    }

    return { apiOrigin, token }
  }

  async function requestStudioJson<T>(
    apiOrigin: string,
    token: string,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const response = await fetchImpl(`${apiOrigin}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${token}`,
          ...(init.body ? { 'content-type': 'application/json' } : {}),
          ...init.headers,
        },
      })
      if (!response.ok) {
        const errorText = (await response.text().catch(() => '')).slice(0, 240)
        throw new Error(`Studio API ${response.status}${errorText ? `: ${errorText}` : ''}`)
      }
      return await response.json() as T
    }
    finally {
      clearTimeout(timeout)
    }
  }

  async function readPlanningPage(
    context: IntegrationProviderContext,
    query: IntegrationEntityQuery = {},
  ): Promise<IntegrationEntityPage> {
    const fetchedAt = new Date().toISOString()
    const { apiOrigin, token, configError } = await resolveCredentials()
    if (configError || !apiOrigin || !token) {
      return {
        items: [],
        collections: [],
        coverage: 'complete',
        fetchedAt,
      }
    }

    const data = await requestStudioJson<StudioPlanningResponseDto>(apiOrigin, token, '/api/planning')
    const instanceId = context.integrationId ?? STUDIO_PLANNING_INTEGRATION_ID
    const accountId = accountIdForOrigin(apiOrigin)
    const queue = data.queue ?? []
    const candidates = data.candidates ?? []

    let items: IntegrationEntity[] = [
      ...queue.map((campaign, index) => mapCampaignToEntity(campaign, {
        apiOrigin,
        instanceId,
        accountId,
        queueIndex: index,
      })),
      ...candidates.map(campaign => mapCampaignToEntity(campaign, {
        apiOrigin,
        instanceId,
        accountId,
      })),
    ]

    const keyword = query.keyword?.trim().toLowerCase()
    if (keyword) {
      items = items.filter(item =>
        item.title.toLowerCase().includes(keyword)
        || (item.description?.toLowerCase().includes(keyword) ?? false)
        || (item.project?.title.toLowerCase().includes(keyword) ?? false),
      )
    }

    if (typeof query.limit === 'number' && Number.isFinite(query.limit) && query.limit > 0)
      items = items.slice(0, Math.floor(query.limit))

    const collectionsMap = new Map<string, string>()
    for (const project of data.projects ?? []) {
      if (project.id && project.title)
        collectionsMap.set(project.id, project.title)
    }
    for (const item of items) {
      if (item.project?.id && !collectionsMap.has(item.project.id))
        collectionsMap.set(item.project.id, item.project.title)
    }

    return {
      items,
      collections: [...collectionsMap.entries()].map(([id, title]) => ({ id, title })),
      currentUser: {
        id: accountId,
        label: `Studio (${accountId})`,
      },
      coverage: 'complete',
      fetchedAt,
    }
  }

  return {
    id: STUDIO_INTEGRATION_PROVIDER_ID,
    apiVersion: '1.0.0',

    async connectionStatus(context: IntegrationProviderContext): Promise<IntegrationConnectionStatus> {
      const { apiOrigin, token, configError } = await resolveCredentials()
      if (configError) {
        return {
          connected: false,
          capabilities: { create: false },
          message: configError,
          forms: [buildConnectionForm(context, apiOrigin)],
        }
      }
      if (!apiOrigin || !token) {
        return {
          connected: false,
          capabilities: { create: false },
          message: localizeMessage(
            context,
            '尚未配置 Studio API 连接；可填写表单或在环境变量设置 STUDIO_API_ORIGIN 与 STUDIO_AUTOMATION_TOKEN。',
            'Configure STUDIO_API_ORIGIN and STUDIO_AUTOMATION_TOKEN (or submit below) to sync Studio planning.',
          ),
          forms: [buildConnectionForm(context, apiOrigin)],
        }
      }

      const host = accountIdForOrigin(apiOrigin)
      const links = [{ title: localizeMessage(context, '打开 Studio Web', 'Open Studio Web'), url: apiOrigin }]
      try {
        const data = await requestStudioJson<StudioPlanningResponseDto>(apiOrigin, token, '/api/planning')
        const queueCount = data.queue?.length ?? 0
        const candidateCount = data.candidates?.length ?? 0
        return {
          connected: true,
          accountLabel: host,
          capabilities: { create: true },
          message: localizeMessage(
            context,
            `已连接 · 排期队列 ${queueCount} 项，候选池 ${candidateCount} 项`,
            `Connected · ${queueCount} queued, ${candidateCount} candidates`,
          ),
          forms: [buildConnectionForm(context, apiOrigin)],
          links,
        }
      }
      catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        return {
          connected: false,
          accountLabel: host,
          capabilities: { create: false },
          message: localizeMessage(
            context,
            `无法连接 Studio API (${host})：${detail}`,
            `Unable to reach Studio API (${host}): ${detail}`,
          ),
          forms: [buildConnectionForm(context, apiOrigin)],
          links,
        }
      }
    },

    connection: {
      async update(context: IntegrationProviderContext, input: Record<string, unknown>): Promise<IntegrationConnectionStatus> {
        const apiOrigin = normalizeStudioApiOrigin(String(input.apiOrigin ?? ''))
        const automationToken = validateToken(String(input.automationToken ?? ''))
        const nextConfig: StudioConnectionConfig = {
          schemaVersion: 1,
          apiOrigin,
          automationToken,
        }
        await writeFileAtomic(configPath, `${JSON.stringify(nextConfig, null, 2)}\n`)
        return providerConnectionStatus(context, nextConfig)
      },
    },

    workItems: {
      list: (context, query) => readPlanningPage(context, query),
      search: (context, query) => readPlanningPage(context, query),
      async create(context, input): Promise<IntegrationEntity> {
        const { apiOrigin, token, configError } = await resolveCredentials()
        if (configError)
          throw new Error(configError)
        if (!apiOrigin || !token)
          throw new Error('Studio API connection must be configured before creating candidates')

        const title = String(input.title ?? '').trim()
        const projectTitle = String(input.projectTitle ?? '').trim()
        const projectUrl = normalizeHttpUrl(String(input.projectUrl ?? '').trim())
        const promotionReason = String(input.promotionReason ?? '').trim()
        const rawTargetDate = typeof input.targetDate === 'string' ? input.targetDate.trim() : ''

        if (!title || !projectTitle || !projectUrl || !promotionReason)
          throw new Error('Title, project name, valid HTTP/HTTPS project URL, and promotion reason are required')
        if (rawTargetDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawTargetDate))
          throw new Error('Target date must use YYYY-MM-DD format')

        const result = await requestStudioJson<StudioCampaignCreateResponseDto>(apiOrigin, token, '/api/campaigns', {
          method: 'POST',
          body: JSON.stringify({
            kind: 'candidate',
            invocationId: `craft-hub-${randomUUID()}`,
            project: {
              canonicalUrl: projectUrl,
              title: projectTitle,
            },
            promotionReason,
            ...(rawTargetDate ? { targetDate: rawTargetDate } : {}),
            title,
          }),
        })

        if (!result.campaign?.id)
          throw new Error('Studio API did not return the created campaign')

        return mapCampaignToEntity({
          ...result.campaign,
          projectTitle: result.campaign.projectTitle ?? result.project?.title ?? projectTitle,
        }, {
          apiOrigin,
          instanceId: context.integrationId ?? STUDIO_PLANNING_INTEGRATION_ID,
          accountId: accountIdForOrigin(apiOrigin),
        })
      },
    },
  }

  async function providerConnectionStatus(
    context: IntegrationProviderContext,
    override: StudioConnectionConfig,
  ): Promise<IntegrationConnectionStatus> {
    const host = accountIdForOrigin(override.apiOrigin)
    const links = [{ title: localizeMessage(context, '打开 Studio Web', 'Open Studio Web'), url: override.apiOrigin }]
    try {
      const data = await requestStudioJson<StudioPlanningResponseDto>(override.apiOrigin, override.automationToken, '/api/planning')
      return {
        connected: true,
        accountLabel: host,
        capabilities: { create: true },
        message: localizeMessage(
          context,
          `已连接 · 排期队列 ${data.queue?.length ?? 0} 项，候选池 ${data.candidates?.length ?? 0} 项`,
          `Connected · ${data.queue?.length ?? 0} queued, ${data.candidates?.length ?? 0} candidates`,
        ),
        forms: [buildConnectionForm(context, override.apiOrigin)],
        links,
      }
    }
    catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      return {
        connected: false,
        accountLabel: host,
        capabilities: { create: false },
        message: localizeMessage(
          context,
          `无法连接 Studio API (${host})：${detail}`,
          `Unable to reach Studio API (${host}): ${detail}`,
        ),
        forms: [buildConnectionForm(context, override.apiOrigin)],
        links,
      }
    }
  }
}
