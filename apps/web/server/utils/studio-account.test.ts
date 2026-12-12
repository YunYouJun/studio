import { Buffer } from 'node:buffer'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import {
  YLF_AUTH_ISSUER,
  YLF_AUTH_JWKS_URI,
  YLF_AUTH_TOKEN_ENDPOINT,
  YLF_AUTH_USERINFO_ENDPOINT,
  YLF_PLATFORM_API_RESOURCE,
} from '@yunlefun/auth/protocol'
import { createEvent } from 'h3'
import { afterEach, expect, it, vi } from 'vitest'
import { endStudioAccountSession, finishStudioAccountLogin, startStudioAccountLogin } from './studio-account'
import { requireStudioUser } from './studio-auth'

const config = vi.hoisted(() => ({
  public: {
    appOrigin: 'https://localhost:3000',
    studioAuthEnabled: true,
    studioUserId: 'existing-local-owner',
  },
  studioAuthClientId: 'studio-web',
  studioAuthSubject: 'yunlefun-owner',
}))

vi.mock('#imports', () => ({ useRuntimeConfig: () => config }))
afterEach(() => {
  vi.unstubAllGlobals()
})

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'EdDSA' }

function issueAccessToken(subject: string) {
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'EdDSA', kid: jwk.kid, typ: 'at+jwt' }
  const claims = {
    aud: YLF_PLATFORM_API_RESOURCE,
    azp: config.studioAuthClientId,
    client_id: config.studioAuthClientId,
    exp: now + 300,
    iat: now,
    iss: YLF_AUTH_ISSUER,
    scope: 'openid profile',
    sub: subject,
  }
  const payload = [header, claims].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.')
  return `${payload}.${sign(null, Buffer.from(payload), privateKey).toString('base64url')}`
}

function makeEvent(url: string, cookie = '', host = 'localhost:3000') {
  const request = new IncomingMessage(new Socket())
  request.url = url
  request.headers = { cookie, host, 'x-forwarded-proto': 'https' }
  return createEvent(request, new ServerResponse(request))
}

async function begin(returnTo: string) {
  const event = makeEvent('/api/session/login')
  const authorization = new URL(await startStudioAccountLogin(event, returnTo))
  const state = authorization.searchParams.get('state')!
  expect(String(event.node.res.getHeader('set-cookie'))).toMatch(/__Host-studio-login-3000=.+HttpOnly; Secure; SameSite=Lax/)
  function callback(overrides: Record<string, string> = {}) {
    const query = new URLSearchParams({ code: 'test-code', iss: YLF_AUTH_ISSUER, state, ...overrides })
    return makeEvent(`/api/session/callback?${query}`, `__Host-studio-login-3000=${state}`)
  }
  return { authorization, callback }
}

function mockProvider(challenge: string, subject: string) {
  const fetch = vi.fn(async (input: unknown, options?: RequestInit) => {
    switch (String(input)) {
      case YLF_AUTH_TOKEN_ENDPOINT: {
        const form = new URLSearchParams(String(options?.body))
        expect(form.get('client_id')).toBe(config.studioAuthClientId)
        expect(form.get('redirect_uri')).toBe(`${config.public.appOrigin}/api/session/callback`)
        expect(createHash('sha256').update(form.get('code_verifier')!).digest('base64url')).toBe(challenge)
        return Response.json({ access_token: issueAccessToken(subject), token_type: 'Bearer' })
      }
      case YLF_AUTH_JWKS_URI:
        return Response.json({ keys: [jwk] })
      case YLF_AUTH_USERINFO_ENDPOINT:
        return Response.json({ name: '工作室账号', sub: subject })
      default:
        throw new Error(`Unexpected auth request: ${input}`)
    }
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

it('signs in the permitted account and keeps its existing Studio workbench owner', async () => {
  await expect(requireStudioUser(makeEvent('/api/workbench'))).rejects.toMatchObject({ statusCode: 401 })
  const { authorization, callback } = await begin('/recordings?draft=one')
  expect(authorization.searchParams.get('code_challenge_method')).toBe('S256')
  expect(authorization.searchParams.get('scope')).toBe('openid profile')
  const provider = mockProvider(authorization.searchParams.get('code_challenge')!, config.studioAuthSubject)

  const event = callback()
  await expect(finishStudioAccountLogin(event)).resolves.toBe('https://localhost:3000/recordings?draft=one')
  const cookies = event.node.res.getHeader('set-cookie') as string[]
  const sessionCookie = cookies.find(cookie => cookie.startsWith('__Host-studio-account-3000='))!
  expect(sessionCookie).toMatch(/HttpOnly; Secure; SameSite=Lax/)
  expect(sessionCookie).not.toContain(config.studioAuthSubject)
  const cookie = sessionCookie.split(';')[0]!
  await expect(requireStudioUser(makeEvent('/api/workbench', cookie))).resolves.toMatchObject({
    name: '工作室账号',
    uid: 'existing-local-owner',
  })
  await expect(requireStudioUser(makeEvent('/api/workbench', cookie, 'localhost:3001'))).rejects.toMatchObject({ statusCode: 403 })

  await expect(finishStudioAccountLogin(callback())).resolves.toBe('/?studio-login=invalid')
  expect(provider.mock.calls.filter(([url]) => url === YLF_AUTH_TOKEN_ENDPOINT)).toHaveLength(1)
  endStudioAccountSession(makeEvent('/api/session/logout', cookie))
  await expect(requireStudioUser(makeEvent('/api/workbench', cookie))).rejects.toMatchObject({ statusCode: 401 })
})

it('rejects the wrong state and issuer before contacting the provider', async () => {
  const { callback } = await begin('/campaigns/next')
  const provider = vi.fn()
  vi.stubGlobal('fetch', provider)
  await expect(finishStudioAccountLogin(callback({ state: 'wrong-state' }))).resolves.toBe('/?studio-login=invalid')
  await expect(finishStudioAccountLogin(callback({ iss: 'https://elsewhere.example' })))
    .resolves
    .toBe('https://localhost:3000/campaigns/next?studio-login=invalid')
  expect(provider).not.toHaveBeenCalled()
})

it('denies an unlisted account and keeps the post-login redirect on loopback', async () => {
  const { authorization, callback } = await begin('/discard/..//elsewhere.example')
  mockProvider(authorization.searchParams.get('code_challenge')!, 'different-yunlefun-account')
  const event = callback()
  await expect(finishStudioAccountLogin(event)).resolves.toBe('https://localhost:3000/?studio-login=forbidden')
  expect(String(event.node.res.getHeader('set-cookie'))).not.toContain('__Host-studio-account-')
})
