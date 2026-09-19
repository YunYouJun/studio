import type { FeishuCreativeTransport, FeishuRecord } from './feishu-creative-types'
import { describe, expect, it, vi } from 'vitest'
import { emptyCreativeFields } from '../../shared/creative-library'
import { createCreativeLibrary } from './creative-library'
import { creativeSaveSchema } from './creative-library-schemas'

const id = '92f4a661-8c31-42b8-86d8-c09d79d85b4d'
function setup() {
  const row: FeishuRecord = { record_id: 'recTopic1', fields: { 名称: '愿望选题', 业务ID: id, 创作阶段: ['备选'], 创作说明: '原说明', 私有补充字段: '不应丢失' } }
  const transport: FeishuCreativeTransport = {
    list: vi.fn(async table => table === 'topics' ? [structuredClone(row)] : []),
    get: vi.fn(async () => structuredClone(row)),
    create: vi.fn(async (_table, fields) => ({ record_id: 'recNew', fields })),
    update: vi.fn(async (_table, _id, fields) => {
      Object.assign(row.fields, fields)
      return structuredClone(row)
    }),
  }
  const library = createCreativeLibrary(transport, { projects: 'projects', topics: 'topics' }, () => new Date('2026-09-17T00:00:00Z'))
  return { library, transport, row }
}

describe('creative library editing without mutating Studio execution state', () => {
  it('reads Feishu changes fresh and saves only changed fields, then verifies the write', async () => {
    const { library, transport, row } = setup()
    const original = (await library.list()).topics[0]!
    const fields = { ...emptyCreativeFields(id), title: original.title, description: original.description, stage: '制作中' as const }
    const saved = await library.save({ kind: 'topics', recordId: original.recordId, expectedVersion: original.version, fields })
    expect(transport.update).toHaveBeenCalledWith('topics', 'recTopic1', { 创作阶段: ['制作中'] })
    expect(saved.stage).toBe('制作中')
    expect(row.fields.私有补充字段).toBe('不应丢失')
    row.fields.名称 = '飞书里修改的标题'
    expect((await library.list()).topics[0]?.title).toBe('飞书里修改的标题')
  })

  it('rejects a stale edit with the current record and does not overwrite it', async () => {
    const { library, row, transport } = setup()
    const original = (await library.list()).topics[0]!
    row.fields.名称 = '远端编辑'
    await expect(library.save({ kind: 'topics', recordId: original.recordId, expectedVersion: original.version, fields: { ...emptyCreativeFields(id), title: '本地编辑' } })).rejects.toMatchObject({ statusCode: 409, data: { current: { title: '远端编辑' } } })
    expect(transport.update).not.toHaveBeenCalled()
  })

  it('returns a stale noneditable snapshot after failure, but never exports stale data', async () => {
    const { library, transport } = setup()
    await library.list()
    vi.mocked(transport.list).mockRejectedValue(new Error('offline'))
    expect(await library.list()).toMatchObject({ stale: true, writable: false, fetchedAt: '2026-09-17T00:00:00.000Z', topics: [{ title: '愿望选题' }] })
    await expect(library.exportData()).rejects.toThrow('offline')
  })

  it('does not report first-time failure as an empty successful library', async () => {
    const { library, transport } = setup()
    vi.mocked(transport.list).mockRejectedValue(new Error('offline'))
    await expect(library.list()).rejects.toThrow('offline')
  })

  it('reuses the same business ID on create retry and detects duplicates', async () => {
    const { library, transport, row } = setup()
    const fields = { ...emptyCreativeFields(id), title: '愿望选题', description: '原说明' }
    expect((await library.save({ kind: 'topics', fields })).recordId).toBe('recTopic1')
    expect(transport.create).not.toHaveBeenCalled()
    vi.mocked(transport.list).mockResolvedValue([row, { ...row, record_id: 'recDuplicate' }])
    await expect(library.list()).rejects.toMatchObject({ statusCode: 422 })
  })

  it('exports raw unmapped fields and explicit backup limitations', async () => {
    const { library, transport } = setup()
    const exported = await library.exportData()
    expect(exported.rawRecords.topics[0]?.fields.私有补充字段).toBe('不应丢失')
    expect(exported).toMatchObject({ schemaVersion: 1, completeness: { documentBodies: false, mediaBinaries: false, atomicSnapshot: false } })
    expect(transport.list).toHaveBeenCalledTimes(2)
  })

  it('accepts native Feishu rows without manual UUIDs and persists a stable ID on first edit', async () => {
    const { library, row, transport } = setup()
    delete row.fields.业务ID
    delete row.fields.创作阶段
    const original = (await library.list()).topics[0]!
    expect(original.stage).toBe('备选')
    expect((await library.list()).topics[0]?.id).toBe(original.id)
    expect(transport.update).not.toHaveBeenCalled()
    await library.save({ kind: 'topics', recordId: original.recordId, expectedVersion: original.version, fields: { ...emptyCreativeFields(original.id), title: original.title, description: original.description } })
    expect(row.fields.业务ID).toBe(original.id)
    expect((await library.list()).topics[0]?.version).toBe(original.version)
  })

  it('verifies a newly created record by reading it back', async () => {
    const { library, transport } = setup()
    const fields = { ...emptyCreativeFields('4b699189-f7b1-411d-9a7c-c1c08a9fae13'), title: '新选题' }
    vi.mocked(transport.create).mockImplementation(async (_table, value) => {
      const created = { record_id: 'recNew', fields: value }
      vi.mocked(transport.get).mockResolvedValue(created)
      return { record_id: created.record_id }
    })
    expect(await library.save({ kind: 'topics', fields })).toMatchObject({ title: '新选题', id: fields.id })
    expect(transport.get).toHaveBeenCalledWith('topics', 'recNew')
  })

  it('archives and restores without deleting records', async () => {
    const { library } = setup()
    let record = (await library.list()).topics[0]!
    for (const stage of ['已归档', '备选'] as const) {
      record = await library.save({ kind: 'topics', recordId: record.recordId, expectedVersion: record.version, fields: { ...emptyCreativeFields(id), title: record.title, description: record.description, stage } })
      expect(record.stage).toBe(stage)
    }
  })

  it('waits for asynchronous create visibility without repeating the write', async () => {
    const { library, transport } = setup()
    const fields = { ...emptyCreativeFields('4b699189-f7b1-411d-9a7c-c1c08a9fae13'), title: '异步新选题' }
    vi.mocked(transport.create).mockImplementation(async (_table, value) => {
      vi.mocked(transport.get)
        .mockRejectedValueOnce(Object.assign(new Error('not visible yet'), { statusCode: 404 }))
        .mockResolvedValue({ record_id: 'recNew', fields: value })
      return { record_id: 'recNew' }
    })
    expect(await library.save({ kind: 'topics', fields })).toMatchObject({ title: '异步新选题' })
    expect(transport.create).toHaveBeenCalledTimes(1)
    expect(transport.get).toHaveBeenCalledTimes(2)
  })

  it('fails closed on invalid links, dates, missing versions and execution fields', () => {
    const input = { kind: 'topics', fields: { ...emptyCreativeFields(id), title: '主题' } }
    expect(creativeSaveSchema.safeParse(input).success).toBe(true)
    for (const bad of [{ url: 'javascript:alert(1)' }, { targetDate: '2026-99-01' }, { targetDate: '2026-02-30' }, { approval: true }])
      expect(creativeSaveSchema.safeParse({ ...input, fields: { ...input.fields, ...bad } }).success).toBe(false)
    expect(creativeSaveSchema.safeParse({ ...input, recordId: 'recTopic1' }).success).toBe(false)
  })

  it('checks the result after update rather than reporting uncertain success', async () => {
    const { library, transport } = setup()
    const original = (await library.list()).topics[0]!
    vi.mocked(transport.update).mockResolvedValue({ record_id: 'recTopic1' })
    await expect(library.save({ kind: 'topics', recordId: original.recordId, expectedVersion: original.version, fields: { ...emptyCreativeFields(id), title: '新版' } })).rejects.toMatchObject({ statusCode: 409 })
  })

  it('accepts an empty single-select cell but rejects multiple stages', async () => {
    const { library, row } = setup()
    row.fields.创作阶段 = []
    expect((await library.list()).topics[0]?.stage).toBe('备选')
    row.fields.创作阶段 = ['备选', '制作中']
    expect(await library.list()).toMatchObject({ stale: true, writable: false, topics: [{ stage: '备选' }] })
    await expect(library.exportData()).rejects.toMatchObject({ statusCode: 422 })
  })
})
