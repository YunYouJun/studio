import { describe, expect, it, vi } from 'vitest'
import { CREATIVE_FIELD_NAMES } from '../../shared/creative-library'
import { createFeishuCreativeClient } from './feishu-creative-client'

const config = { appId: 'app', appSecret: 'secret', appToken: 'base', projectsTableId: 'projects', topicsTableId: 'topics' }
const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })
const fields = Object.values(CREATIVE_FIELD_NAMES)
function matrix(ids: string[] = ['rec1'], hasMore = false, rev = 5) {
  return {
    fields,
    field_id_list: fields.map((_, index) => `fld${index}`),
    field_type_list: fields.map(name => name === '创作阶段' ? 'select' : 'text'),
    record_id_list: ids,
    data: ids.map(() => fields.map(name => name === '创作阶段' ? ['备选'] : null)),
    has_more: hasMore,
    rev,
  }
}
function responses(...data: unknown[]) {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json({ code: 0, tenant_access_token: 'token', expire: 7200 }))
  for (const value of data)
    fetcher.mockResolvedValueOnce(json({ code: 0, data: value }))
  return fetcher
}

describe('feishu creative transport', () => {
  it('consumes all pages and caches authentication, not editable records', async () => {
    const fetcher = responses(matrix(['rec1'], true), matrix(['rec2']), matrix(['rec3']))
    const client = createFeishuCreativeClient(config, fetcher)
    expect(await client.list('topics')).toHaveLength(2)
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[1]?.[0]).toBe('https://open.feishu.cn/open-apis/base/v3/bases/base/tables/topics/records?limit=200&offset=0')
    expect(fetcher.mock.calls[2]?.[0]).toContain('offset=1')
    expect((await client.list('topics'))[0]?.record_id).toBe('rec3')
    expect(fetcher).toHaveBeenCalledTimes(4)
  })

  it('fails closed on repeated pages, changed revisions and empty continuing pages', async () => {
    for (const pages of [
      [matrix(['rec1'], true), matrix(['rec1'])],
      [matrix(['rec1'], true), matrix(['rec2'], false, 6)],
      [matrix([], true)],
    ]) {
      const fetcher = responses(...pages)
      await expect(createFeishuCreativeClient(config, fetcher).list('topics')).rejects.toMatchObject({ statusCode: 502 })
      expect(fetcher).toHaveBeenCalledTimes(pages.length + 1)
    }
  })

  it('preserves cell values and extra columns using the returned column order', async () => {
    const page = matrix()
    page.fields = [...page.fields, '自定义']
    page.field_id_list.push('fldExtra')
    page.field_type_list.push('text')
    const cells: unknown[] = [...page.data[0]!, '保留内容']
    cells[fields.indexOf('名称')] = '真实标题'
    const fetcher = responses({ ...page, data: [cells] })
    expect(await createFeishuCreativeClient(config, fetcher).list('topics')).toEqual([
      { record_id: 'rec1', fields: expect.objectContaining({ 名称: '真实标题', 创作阶段: ['备选'], 自定义: '保留内容', 计划日期: null }) },
    ])
  })

  it('rejects missing columns, wrong types, malformed matrices and legacy envelopes', async () => {
    const page = matrix()
    for (const value of [
      { ...page, data: [[]] },
      { ...page, record_id_list: [] },
      { ...page, fields: page.fields.map(name => name === '名称' ? '已改名' : name) },
      { ...page, field_type_list: page.field_type_list.map(() => 'text') },
      { ...page, field_id_list: [] },
      { ...page, has_more: undefined },
      { ...page, rev: undefined },
      { items: [], has_more: false },
    ]) {
      await expect(createFeishuCreativeClient(config, responses(value)).list('topics')).rejects.toThrow()
    }
    expect(await createFeishuCreativeClient(config, responses(matrix([]))).list('topics')).toEqual([])
  })

  it('reads a single record with batch_get and rejects a missing or mismatched ID', async () => {
    const fetcher = responses(matrix(), matrix([]), matrix(['recOther']))
    const client = createFeishuCreativeClient(config, fetcher)
    expect((await client.get('topics', 'rec1')).record_id).toBe('rec1')
    expect(fetcher.mock.calls[1]).toEqual([
      expect.stringContaining('/records/batch_get'),
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ record_id_list: ['rec1'] }), redirect: 'error' }),
    ])
    await expect(client.get('topics', 'rec1')).rejects.toMatchObject({ statusCode: 404 })
    await expect(client.get('topics', 'rec1')).rejects.toMatchObject({ statusCode: 502 })
  })

  it('sends v3 field maps without a fields wrapper and returns write acknowledgements', async () => {
    const values = { 名称: '测试', 创作阶段: ['备选'] }
    const patch = { 创作阶段: ['已归档'], 创作说明: '' }
    const fetcher = responses({ record_id_list: ['recNew'] }, { update: patch })
    const client = createFeishuCreativeClient(config, fetcher)
    expect(await client.create('topics', values)).toEqual({ record_id: 'recNew' })
    expect(await client.update('topics', 'recNew', patch)).toEqual({ record_id: 'recNew' })
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({ method: 'POST', body: JSON.stringify(values) })
    expect(fetcher.mock.calls[2]).toEqual([
      expect.stringContaining('/records/recNew'),
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify(patch) }),
    ])
  })

  it('does not treat missing write acknowledgements or ignored fields as success', async () => {
    for (const value of [{}, { record_id_list: [] }, { record_id_list: ['rec1', 'rec2'] }]) {
      const fetcher = responses(value)
      await expect(createFeishuCreativeClient(config, fetcher).create('topics', { 名称: '测试' })).rejects.toMatchObject({ statusCode: 502 })
      expect(fetcher).toHaveBeenCalledTimes(2)
    }
    await expect(createFeishuCreativeClient(config, responses({ update: {}, ignored_fields: ['名称'] })).update('topics', 'rec1', { 名称: '测试' })).rejects.toMatchObject({ statusCode: 502 })
  })

  it('never retries uncertain writes or returns private upstream error messages', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json({ code: 0, tenant_access_token: 'token', expire: 7200 }))
      .mockResolvedValueOnce(json({ code: 99, msg: 'private secret content' }))
    await expect(createFeishuCreativeClient(config, fetcher).create('topics', { 名称: 'hello' })).rejects.toMatchObject({ statusCode: 502, statusMessage: 'Feishu request failed. Refresh before retrying a write.' })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('does not send credentials to an unconfigured table', async () => {
    const fetcher = vi.fn<typeof fetch>()
    await expect(createFeishuCreativeClient(config, fetcher).list('other')).rejects.toMatchObject({ statusCode: 400 })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
