import type { FeishuCreativeConfig, FeishuCreativeTransport, FeishuRecord } from './feishu-creative-types'
import { createError } from 'h3'
import { CREATIVE_FIELD_NAMES } from '../../shared/creative-library'

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string' && item.length > 0)
}

function invalidResponse(): never {
  throw createError({ statusCode: 502, statusMessage: 'Feishu records response is incomplete; refresh before retrying a write' })
}

// Base v3 returns a matrix, not bitable v1's array of { record_id, fields }.
function decodeMatrix(value: unknown) {
  if (!object(value))
    return invalidResponse()
  const { fields, field_id_list: fieldIds, field_type_list: fieldTypes, record_id_list: ids, data, rev, has_more: hasMore } = value
  if (!stringList(fields) || !stringList(fieldIds) || !stringList(fieldTypes) || !stringList(ids)
    || !Array.isArray(data) || data.length !== ids.length
    || fields.length !== fieldIds.length || fields.length !== fieldTypes.length
    || new Set(fields).size !== fields.length || new Set(fieldIds).size !== fieldIds.length
    || new Set(ids).size !== ids.length || ids.some(id => !/^rec[a-z0-9]+$/i.test(id))
    || typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0 || typeof hasMore !== 'boolean') {
    return invalidResponse()
  }
  for (const [key, name] of Object.entries(CREATIVE_FIELD_NAMES)) {
    const index = fields.indexOf(name)
    if (index < 0 || fieldTypes[index] !== (key === 'stage' ? 'select' : 'text'))
      throw createError({ statusCode: 422, statusMessage: 'Feishu creative table schema has changed; restore the documented fields and types' })
  }
  const rows: FeishuRecord[] = data.map((cells: unknown, index) => {
    if (!Array.isArray(cells) || cells.length !== fields.length)
      return invalidResponse()
    return { record_id: ids[index]!, fields: Object.fromEntries(fields.map((name, column) => [name, cells[column]])) }
  })
  return { rows, rev, hasMore }
}

export function createFeishuCreativeClient(config: FeishuCreativeConfig, fetcher: typeof fetch = fetch): FeishuCreativeTransport {
  let token: { value: string, expiresAt: number } | undefined
  async function call(path: string, method = 'GET', body?: unknown, authorization?: string): Promise<Record<string, unknown>> {
    try {
      const response = await fetcher(`https://open.feishu.cn/open-apis/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15_000),
        redirect: 'error',
      })
      const result: unknown = await response.json()
      if (!response.ok || !object(result) || result.code !== 0)
        throw new Error('Feishu request failed')
      return result
    }
    catch {
      // Do not expose provider messages, URLs, credentials or private response bodies.
      throw createError({ statusCode: 502, statusMessage: 'Feishu request failed. Refresh before retrying a write.' })
    }
  }
  async function accessToken(): Promise<string> {
    if (token && token.expiresAt > Date.now())
      return token.value
    const result = await call('auth/v3/tenant_access_token/internal', 'POST', { app_id: config.appId, app_secret: config.appSecret })
    if (typeof result.tenant_access_token !== 'string' || !result.tenant_access_token
      || typeof result.expire !== 'number' || !Number.isFinite(result.expire) || result.expire <= 0) {
      throw createError({ statusCode: 502, statusMessage: 'Feishu authentication response is invalid' })
    }
    token = { value: result.tenant_access_token, expiresAt: Date.now() + Math.max(0, result.expire - 120) * 1000 }
    return token.value
  }
  async function records(tableId: string, suffix = '', method = 'GET', body?: unknown) {
    if (![config.projectsTableId, config.topicsTableId].includes(tableId))
      throw createError({ statusCode: 400, statusMessage: 'Unknown creative table' })
    return (await call(`base/v3/bases/${encodeURIComponent(config.appToken)}/tables/${encodeURIComponent(tableId)}/records${suffix}`, method, body, await accessToken())).data
  }
  return {
    async list(tableId) {
      const all: FeishuRecord[] = []
      const visited = new Set<string>()
      let revision: number | undefined
      for (;;) {
        // No view filter/projection: exports must retain archived rows and custom cells.
        const page = decodeMatrix(await records(tableId, `?limit=200&offset=${all.length}`))
        if ((revision !== undefined && revision !== page.rev) || page.rows.length > 200
          || (page.hasMore && page.rows.length === 0) || all.length + page.rows.length > 50_000
          || page.rows.some(row => visited.has(row.record_id))) {
          throw createError({ statusCode: 502, statusMessage: 'Feishu pagination changed or is incomplete; no partial snapshot was saved' })
        }
        revision = page.rev
        page.rows.forEach(row => visited.add(row.record_id))
        all.push(...page.rows)
        if (!page.hasMore)
          return all
      }
    },
    async get(tableId, id) {
      const page = decodeMatrix(await records(tableId, '/batch_get', 'POST', { record_id_list: [id] }))
      if (page.hasMore || page.rows.length > 1 || (page.rows[0] && page.rows[0].record_id !== id))
        return invalidResponse()
      if (!page.rows[0])
        throw createError({ statusCode: 404, statusMessage: 'Creative record not found; refresh before retrying' })
      return page.rows[0]
    },
    async create(tableId, fields) {
      const result = await records(tableId, '', 'POST', fields)
      if (!object(result) || !stringList(result.record_id_list) || result.record_id_list.length !== 1 || !/^rec[a-z0-9]+$/i.test(result.record_id_list[0]!))
        return invalidResponse()
      return { record_id: result.record_id_list[0]! }
    },
    async update(tableId, id, fields) {
      const result = await records(tableId, `/${encodeURIComponent(id)}`, 'PATCH', fields)
      if (!object(result) || !object(result.update) || Object.keys(fields).some(key => !Object.hasOwn(result.update as object, key)))
        return invalidResponse()
      return { record_id: id }
    },
  }
}
