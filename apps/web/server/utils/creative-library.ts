import type { CreativeFields, CreativeKind, CreativeRecord, CreativeSaveInput, CreativeSnapshot } from '../../shared/creative-library-types'
import type { FeishuCreativeTransport, FeishuRecord } from './feishu-creative-types'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { createError } from 'h3'
import { CREATIVE_FIELD_NAMES } from '../../shared/creative-library'
import { creativeFieldsSchema } from './creative-library-schemas'

function textCell(value: unknown): string {
  if (value == null)
    return ''
  if (typeof value === 'string')
    return value
  if (Array.isArray(value) && value.every(item => item && typeof item.text === 'string'))
    return value.map(item => item.text).join('')
  throw createError({ statusCode: 422, statusMessage: 'Creative fields must use the documented text/select schema' })
}

function nativeBusinessId(table: string, recordId: string): string {
  // UUID v5 (URL namespace). Read-only, repeatable until first Studio save persists it.
  const hash = createHash('sha1').update(Buffer.from('6ba7b8119dad11d180b400c04fd430c8', 'hex')).update(`studio:feishu:${table}:${recordId}`).digest()
  hash[6] = (hash[6]! & 0x0F) | 0x50
  hash[8] = (hash[8]! & 0x3F) | 0x80
  const hex = hash.subarray(0, 16).toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function decode(row: FeishuRecord, table: string): CreativeRecord {
  const candidate = Object.fromEntries(Object.entries(CREATIVE_FIELD_NAMES).map(([key, name]) => {
    const cell = row.fields[name]
    if (key === 'stage' && Array.isArray(cell)) {
      if (cell.length > 1 || cell.some(value => typeof value !== 'string'))
        throw createError({ statusCode: 422, statusMessage: 'Creative stage must contain at most one option' })
      return [key, cell[0] ?? '']
    }
    return [key, textCell(cell)]
  }))
  candidate.id ||= nativeBusinessId(table, row.record_id)
  candidate.stage ||= '备选'
  const parsed = creativeFieldsSchema.safeParse(candidate)
  if (!parsed.success || !/^rec[a-z0-9]+$/i.test(row.record_id))
    throw createError({ statusCode: 422, statusMessage: 'Invalid creative record. Check business ID, title, stage, date and links in Feishu.' })
  return { ...parsed.data, recordId: row.record_id, version: createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex') }
}

function encode(fields: Partial<CreativeFields>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [CREATIVE_FIELD_NAMES[key as keyof CreativeFields], key === 'stage' ? [value] : value]))
}

export function createCreativeLibrary(transport: FeishuCreativeTransport, tables: Record<CreativeKind, string>, now = () => new Date()) {
  let snapshot: CreativeSnapshot | undefined

  function decodeRows(kind: CreativeKind, raw: FeishuRecord[]): CreativeRecord[] {
    const rows = raw.map(row => decode(row, tables[kind]))
    if (new Set(rows.map(row => row.id)).size !== rows.length)
      throw createError({ statusCode: 422, statusMessage: 'Duplicate creative business IDs; resolve duplicates in Feishu first' })
    return rows
  }

  async function readRows(kind: CreativeKind): Promise<CreativeRecord[]> {
    return decodeRows(kind, await transport.list(tables[kind]))
  }

  function validateReferences(projects: CreativeRecord[], topics: CreativeRecord[]) {
    if (projects.some(project => project.projectId))
      throw createError({ statusCode: 422, statusMessage: 'Projects cannot reference another project' })
    if (topics.some(topic => topic.projectId && !projects.some(project => project.id === topic.projectId)))
      throw createError({ statusCode: 422, statusMessage: 'A creative topic refers to a missing project' })
  }

  async function list(): Promise<CreativeSnapshot> {
    try {
      const [projects, topics] = await Promise.all([readRows('projects'), readRows('topics')])
      validateReferences(projects, topics)
      snapshot = { configured: true, writable: true, fetchedAt: now().toISOString(), stale: false, message: '', projects, topics }
      return snapshot
    }
    catch (error) {
      if (!snapshot)
        throw error
      return { ...snapshot, writable: false, stale: true, message: '飞书暂时不可用或数据格式有误。显示上次成功读取的数据；请刷新后再编辑。' }
    }
  }

  async function confirmWrite(table: string, recordId: string, expected: Partial<CreativeFields>): Promise<CreativeRecord> {
    let current: CreativeRecord | undefined
    // Base v3 writes may become visible asynchronously. Retry reads only, never writes.
    for (const delay of [0, 200, 800]) {
      if (delay)
        await new Promise(resolve => setTimeout(resolve, delay))
      try {
        current = decode(await transport.get(table, recordId), table)
        if (Object.keys(expected).every(key => current![key as keyof CreativeFields] === expected[key as keyof CreativeFields]))
          return current
      }
      catch (error) {
        if (!(error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404))
          throw error
      }
    }
    throw createError({
      statusCode: 409,
      statusMessage: '保存已提交，但回读尚未一致，可能仍在同步或发生并发修改。请刷新核对，不要重复创建或盲目提交。',
      data: current ? { current } : undefined,
    })
  }

  async function save(input: CreativeSaveInput): Promise<CreativeRecord> {
    const fields = creativeFieldsSchema.parse(input.fields)
    const table = tables[input.kind]
    const rawCurrent = input.recordId ? await transport.get(table, input.recordId) : undefined
    const current = rawCurrent ? decode(rawCurrent, table) : undefined
    if (current && (current.id !== fields.id || current.version !== input.expectedVersion))
      throw createError({ statusCode: 409, statusMessage: '飞书内容已改变。你的输入仍保留，请加载远端版本后比较再保存。', data: { current } })
    if (input.kind === 'projects' && fields.projectId)
      throw createError({ statusCode: 400, statusMessage: 'Projects cannot reference another project' })
    if (input.kind === 'topics' && fields.projectId) {
      const projects = await readRows('projects')
      if (!projects.some(project => project.id === fields.projectId && (project.stage !== '已归档' || current?.projectId === fields.projectId)))
        throw createError({ statusCode: 409, statusMessage: 'Select an existing active project' })
    }
    if (!current) {
      // Reuse the caller's stable business ID after an uncertain response. Never auto-retry POST.
      const existing = (await readRows(input.kind)).find(row => row.id === fields.id)
      if (existing) {
        if (Object.keys(CREATIVE_FIELD_NAMES).every(key => existing[key as keyof CreativeFields] === fields[key as keyof CreativeFields]))
          return existing
        throw createError({ statusCode: 409, statusMessage: 'This business ID already exists. Refresh and edit the existing record.' })
      }
      const created = await transport.create(table, encode(fields))
      return confirmWrite(table, created.record_id, fields)
    }
    const patch = Object.fromEntries(Object.keys(CREATIVE_FIELD_NAMES).filter(key => current[key as keyof CreativeFields] !== fields[key as keyof CreativeFields]).map(key => [key, fields[key as keyof CreativeFields]]))
    if (!textCell(rawCurrent?.fields[CREATIVE_FIELD_NAMES.id]))
      patch.id = fields.id
    if (!Object.keys(patch).length)
      return current
    await transport.update(table, current.recordId, encode(patch))
    return confirmWrite(table, current.recordId, patch)
  }

  async function exportData() {
    const raw = await Promise.all([transport.list(tables.projects), transport.list(tables.topics)])
    const projects = decodeRows('projects', raw[0])
    const topics = decodeRows('topics', raw[1])
    validateReferences(projects, topics)
    return {
      format: 'studio-creative-library',
      schemaVersion: 1,
      exportedAt: now().toISOString(),
      fields: CREATIVE_FIELD_NAMES,
      projects,
      topics,
      rawRecords: { projects: raw[0], topics: raw[1] },
      completeness: { records: true, documentBodies: false, mediaBinaries: false, atomicSnapshot: false },
      note: '创作数据导出，不是完整系统备份。文档正文、媒体、Git 制作稿与 Studio 执行记录需分别备份；导出期间请暂停编辑。',
    }
  }
  return { list, save, exportData }
}
