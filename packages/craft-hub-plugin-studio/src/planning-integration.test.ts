import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createStudioPlanningIntegrationProvider,
  normalizeStudioApiOrigin,
} from './planning-integration.js'

const tempDirs: string[] = []

async function createTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('studio planning integration provider', () => {
  it('validates Studio API origins and rejects insecure remote origins', () => {
    expect(normalizeStudioApiOrigin('http://localhost:3000/')).toBe('http://localhost:3000')
    expect(normalizeStudioApiOrigin('https://studio.yunle.fun/')).toBe('https://studio.yunle.fun')
    expect(() => normalizeStudioApiOrigin('http://studio.yunle.fun')).toThrow(/https/)
    expect(() => normalizeStudioApiOrigin('https://user:pass@studio.yunle.fun')).toThrow(/credentials/)
  })

  it('reports disconnected state safely and lists empty items when unconfigured', async () => {
    const root = await createTempDir('studio-plugin-unconf-')
    const provider = createStudioPlanningIntegrationProvider({
      connectionConfigPath: join(root, 'conn.json'),
      env: {},
    })

    const status = await provider.connectionStatus({ locale: 'zh-CN' })
    expect(status.connected).toBe(false)
    expect(status.forms).toHaveLength(1)

    const page = await provider.workItems!.list({ locale: 'zh-CN' }, {})
    expect(page.items).toEqual([])
    expect(page.coverage).toBe('complete')
  })

  it('maps Studio planning queue/candidates and persists updated credentials safely', async () => {
    const root = await createTempDir('studio-plugin-conn-')
    const configPath = join(root, 'conn.json')
    const seenAuthHeaders: string[] = []

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const headers = new Headers(init?.headers)
      seenAuthHeaders.push(headers.get('authorization') ?? '')

      if (url.endsWith('/api/planning')) {
        return new Response(JSON.stringify({
          projects: [{ id: 'proj_hub', title: 'Craft Hub' }],
          queue: [{
            id: 'cmp_q1',
            title: 'Craft Hub v1 Release',
            projectId: 'proj_hub',
            projectTitle: 'Craft Hub',
            projectUrl: 'https://github.com/YunYouJun/craft-hub',
            promotionReason: 'Document spaces launch',
            queueRank: 1024,
            stage: 'queued',
            targetDate: '2026-12-01',
            updatedAt: '2026-11-28T10:00:00.000Z',
          }],
          candidates: [{
            id: 'cmp_c1',
            title: 'Still Motion Intro',
            projectId: 'proj_hub',
            projectTitle: 'Craft Hub',
            stage: 'candidate',
            updatedAt: '2026-11-27T10:00:00.000Z',
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } })
      }

      if (url.endsWith('/api/campaigns') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { title: string, invocationId: string }
        expect(body.invocationId).toMatch(/^craft-hub-/)
        return new Response(JSON.stringify({
          campaign: {
            id: 'cmp_new',
            title: body.title,
            projectId: 'proj_hub',
            projectTitle: 'Craft Hub',
            stage: 'candidate',
            updatedAt: '2026-11-28T12:00:00.000Z',
          },
        }), { status: 200, headers: { 'content-type': 'application/json' } })
      }

      return new Response('Not Found', { status: 404 })
    }

    const provider = createStudioPlanningIntegrationProvider({
      connectionConfigPath: configPath,
      env: {},
      fetch: mockFetch,
    })

    const updated = await provider.connection!.update({ locale: 'en' }, {
      apiOrigin: 'http://localhost:3000/',
      automationToken: 'secret-token-value',
    })
    expect(updated.connected).toBe(true)
    expect(updated.accountLabel).toBe('localhost:3000')
    expect(JSON.stringify(updated)).not.toContain('secret-token-value')

    const persisted = await readFile(configPath, 'utf8')
    expect(persisted).toContain('http://localhost:3000')

    const page = await provider.workItems!.list({ integrationId: 'studio-planning', locale: 'zh-CN' }, {})
    expect(page.items).toHaveLength(2)
    expect(page.items[0]).toMatchObject({
      id: 'cmp_q1',
      status: 'queued',
      statusCategory: 'planning',
      important: true,
      dueDate: { dateTime: '2026-12-01T00:00:00', timeZone: 'Asia/Shanghai', precision: 'date' },
      sourceRef: {
        providerId: 'studio',
        instanceId: 'studio-planning',
        accountId: 'localhost:3000',
        containerId: 'proj_hub',
        kind: 'campaign',
        itemId: 'cmp_q1',
      },
    })

    const filtered = await provider.workItems!.search({}, { keyword: 'motion' })
    expect(filtered.items.map(item => item.id)).toEqual(['cmp_c1'])

    const created = await provider.workItems!.create!({ integrationId: 'studio-planning' }, {
      title: 'New Idea',
      projectTitle: 'Craft Hub',
      projectUrl: 'https://github.com/YunYouJun/craft-hub',
      promotionReason: 'Explain local-first workflow',
      targetDate: '2026-12-10',
    })
    expect(created.id).toBe('cmp_new')
    expect(seenAuthHeaders.every(header => header === 'Bearer secret-token-value')).toBe(true)
  })
})
