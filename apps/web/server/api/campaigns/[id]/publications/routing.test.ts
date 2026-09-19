import { globSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createApp, createRouter, defineEventHandler, getRouterParams, toWebHandler } from 'h3'
import { describe, expect, it } from 'vitest'

describe('publication file routes', () => {
  it('keeps Bilibili generic operations reachable beside its reconciliation endpoint', async () => {
    const router = createRouter()
    const directory = fileURLToPath(new URL('.', import.meta.url))
    for (const file of globSync('**/*.{get,put,post,patch}.ts', { cwd: directory })) {
      const method = file.split('.').at(-2)! as 'get' | 'put' | 'post' | 'patch'
      const path = file.replace(/\.(get|put|post|patch)\.ts$/u, '').replace(/\[([^\]]+)\]/gu, ':$1')
      router.add(`/api/campaigns/:id/publications/${path}`, defineEventHandler(event => ({ file, params: getRouterParams(event) })), method)
    }
    const request = toWebHandler(createApp().use(router))
    for (const [path, method] of [['pack', 'PUT'], ['dispatch', 'POST'], ['execution', 'GET'], ['reconcile', 'POST'], ['', 'PATCH']]) {
      const response = await request(new Request(`http://localhost/api/campaigns/test/publications/bilibili${path ? `/${path}` : ''}`, { method }))
      expect(response.status, `${method} ${path}`).toBe(200)
      expect((await response.json()).params).toMatchObject({ id: 'test', platform: 'bilibili' })
    }
  })
})
