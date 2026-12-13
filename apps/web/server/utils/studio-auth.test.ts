import type { H3Event } from 'h3'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { createEvent } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isValidStudioAutomationToken } from '../../config/studio-automation'
import { assertStudioSameOrigin, localReleaseToken, requireReleaseUser, requireStudioPlanningActor, requireStudioUser } from './studio-auth'

const state = vi.hoisted(() => ({
  config: {
    public: {
      appOrigin: 'http://localhost:3000',
      studioUserId: 'studio-local-user',
    },
    studioAutomationToken: 'studio-automation-token-with-at-least-32-characters',
    studioAutomationUserId: '',
    studioLocalCodex: 'false',
  },
}))

vi.mock('#imports', () => ({ useRuntimeConfig: () => state.config }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function makeEvent(url: string, headers: Record<string, string> = {}): H3Event {
  const req = new IncomingMessage(new Socket())
  req.url = url
  req.headers = headers
  return createEvent(req, new ServerResponse(req))
}

describe('studio automation token', () => {
  const token = 'studio-automation-token-with-at-least-32-characters'

  it('uses exact constant-time-compatible token matching', () => {
    expect(isValidStudioAutomationToken(token, token)).toBe(true)
    expect(isValidStudioAutomationToken(`${token}-wrong`, token)).toBe(false)
    expect(isValidStudioAutomationToken('', token)).toBe(false)
  })

  it('rejects weak server-side secrets', () => {
    expect(isValidStudioAutomationToken('short', 'short')).toBe(false)
  })
})

describe('studio local access and CSRF guards', () => {
  it('allows loopback requests and rejects non-loopback hosts', async () => {
    await expect(requireStudioUser(makeEvent('/api/workbench', { host: 'localhost:3000' }))).resolves.toMatchObject({
      uid: 'studio-local-user',
    })
    await expect(requireStudioUser(makeEvent('/api/workbench', { host: 'evil.example.com' }))).rejects.toMatchObject({
      statusCode: 403,
    })
  })

  it('enforces exact loopback Origin on mutations', () => {
    expect(() => assertStudioSameOrigin(makeEvent('/api/campaigns', {
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
    }))).not.toThrow()

    expect(() => assertStudioSameOrigin(makeEvent('/api/campaigns', {
      host: 'localhost:3000',
      origin: 'https://example.com',
    }))).toThrow()

    expect(() => assertStudioSameOrigin(makeEvent('/api/campaigns', {
      host: 'evil.example.com',
      origin: 'https://evil.example.com',
    }))).toThrow()
  })

  it('authenticates local planning requests with bearer token or same-origin session', async () => {
    await expect(requireStudioPlanningActor(makeEvent('/api/planning', {
      authorization: `Bearer ${state.config.studioAutomationToken}`,
      host: '127.0.0.1:3000',
    }))).resolves.toMatchObject({
      source: 'automation',
      user: { uid: 'studio-local-user' },
    })

    await expect(requireStudioPlanningActor(makeEvent('/api/planning', {
      authorization: 'Bearer wrong-token',
      host: '127.0.0.1:3000',
    }))).rejects.toMatchObject({
      statusCode: 401,
    })
  })
})

it('confines the built-in Drive MCP token to local sync, separate from the automation account', async () => {
  const event = makeEvent('/api/tools/sync/releases', { host: 'localhost:3000', authorization: `Bearer ${localReleaseToken()}` })
  await expect(requireReleaseUser(event)).rejects.toMatchObject({ statusCode: 401 })
  state.config.studioAutomationUserId = 'separate-bot'
  state.config.studioLocalCodex = 'true'
  try {
    await expect(requireReleaseUser(event)).resolves.toMatchObject({ uid: 'studio-local-user' })
    await expect(requireStudioPlanningActor(event)).rejects.toMatchObject({ statusCode: 401 })
    const external = makeEvent('/api/tools/sync/releases', { host: 'external.example', authorization: `Bearer ${localReleaseToken()}` })
    await expect(requireReleaseUser(external)).rejects.toMatchObject({ statusCode: 403 })
  }
  finally {
    state.config.studioLocalCodex = 'false'
    state.config.studioAutomationUserId = ''
  }
})
