import type { H3Event } from 'h3'
import type { StudioUser } from '../../shared/local-user'
import { exchangeAuthCode } from '@yunlefun/auth/client'
import {
  buildAuthorizationUrl,
  derivePkceChallenge,
  generateRandomBase64Url,
  parseAuthorizationCallback,
  sanitizeReturnPath,
  YLF_AUTH_ISSUER,
  YLF_PLATFORM_API_RESOURCE,
} from '@yunlefun/auth/protocol'
import { fetchUserInfo, verifyAccessToken } from '@yunlefun/auth/server'
import { createError, deleteCookie, getCookie, getRequestURL, setCookie } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isStudioLoopbackOrigin } from '../../config/studio-runtime'

const CALLBACK_PATH = '/api/session/callback'
const LOGIN_TTL_SECONDS = 600
const COOKIE_OPTIONS = { httpOnly: true, path: '/', sameSite: 'lax', secure: true } as const
const LOGIN_SCOPE = ['openid', 'profile']

interface LoginAttempt {
  codeVerifier: string
  expiresAt: number
  redirectUri: string
  returnTo: string
}

interface AccountSession {
  clientId: string
  expiresAt: number
  profile: Omit<StudioUser, 'uid'>
  subject: string
}

const loginAttempts = new Map<string, LoginAttempt>()
const accountSessions = new Map<string, AccountSession>()

function storeExpiring<T extends { expiresAt: number }>(store: Map<string, T>, key: string, value: T) {
  const now = Date.now()
  for (const [id, item] of store) {
    if (item.expiresAt <= now)
      store.delete(id)
  }
  store.set(key, value)
}

function getSettings(event: H3Event) {
  const config = useRuntimeConfig(event)
  if (String(config.public.studioAuthEnabled) !== 'true')
    throw createError({ statusCode: 404, statusMessage: 'Studio account sign-in is disabled' })

  const origin = String(config.public.appOrigin)
  const clientId = String(config.studioAuthClientId ?? '').trim()
  const subject = String(config.studioAuthSubject ?? '').trim()
  if (!isStudioLoopbackOrigin(origin) || !origin.startsWith('https://') || new URL(origin).origin !== origin || !clientId || !subject)
    throw createError({ statusCode: 503, statusMessage: 'Studio account sign-in needs a registered HTTPS loopback origin and account subject' })
  if (getRequestURL(event).origin !== origin)
    throw createError({ statusCode: 403, statusMessage: 'Use the configured Studio account origin' })

  const port = new URL(origin).port || '443'
  return {
    clientId,
    loginCookie: `__Host-studio-login-${port}`,
    origin,
    redirectUri: `${origin}${CALLBACK_PATH}`,
    sessionCookie: `__Host-studio-account-${port}`,
    subject,
  }
}

export function getStudioAccountUser(event: H3Event, uid: string): StudioUser | null {
  const { clientId, sessionCookie, subject } = getSettings(event)
  const id = getCookie(event, sessionCookie) ?? ''
  const session = accountSessions.get(id)
  if (!session || session.expiresAt <= Date.now() || session.subject !== subject || session.clientId !== clientId) {
    accountSessions.delete(id)
    return null
  }
  return { ...session.profile, uid }
}

export async function startStudioAccountLogin(event: H3Event, requestedReturnTo: unknown): Promise<string> {
  const { clientId, loginCookie, origin, redirectUri } = getSettings(event)
  const state = generateRandomBase64Url()
  const codeVerifier = generateRandomBase64Url()
  const destination = new URL(sanitizeReturnPath(requestedReturnTo), origin)
  const switchAccount = destination.searchParams.get('studio-login') === 'forbidden'
  destination.searchParams.delete('studio-login')
  const returnTo = destination.origin !== origin || destination.pathname.startsWith('/api/')
    ? '/'
    : destination.href

  const authorizeUrl = buildAuthorizationUrl({
    clientId,
    codeChallenge: await derivePkceChallenge(codeVerifier),
    redirectUri,
    resource: YLF_PLATFORM_API_RESOURCE,
    scope: LOGIN_SCOPE,
    screenHint: 'login',
    state,
    prompt: switchAccount ? 'login select_account' : undefined,
  })

  loginAttempts.delete(getCookie(event, loginCookie) ?? '')
  storeExpiring(loginAttempts, state, { codeVerifier, expiresAt: Date.now() + LOGIN_TTL_SECONDS * 1000, redirectUri, returnTo })
  setCookie(event, loginCookie, state, { ...COOKIE_OPTIONS, maxAge: LOGIN_TTL_SECONDS })
  return authorizeUrl
}

export async function finishStudioAccountLogin(event: H3Event): Promise<string> {
  const { clientId, loginCookie, origin, redirectUri, sessionCookie, subject } = getSettings(event)
  const callback = parseAuthorizationCallback(getRequestURL(event).search)
  const state = getCookie(event, loginCookie) ?? ''
  const attempt = loginAttempts.get(state)
  if (!attempt || attempt.expiresAt <= Date.now() || attempt.redirectUri !== redirectUri || callback?.state !== state)
    return '/?studio-login=invalid'

  loginAttempts.delete(state)
  deleteCookie(event, loginCookie, COOKIE_OPTIONS)
  const destination = new URL(attempt.returnTo, origin)
  if (!callback.ok || callback.iss !== YLF_AUTH_ISSUER) {
    destination.searchParams.set('studio-login', 'invalid')
    return destination.href
  }

  try {
    const { accessToken } = await exchangeAuthCode({
      clientId,
      code: callback.code,
      codeVerifier: attempt.codeVerifier,
      issuer: YLF_AUTH_ISSUER,
      redirectUri,
      resource: YLF_PLATFORM_API_RESOURCE,
    })
    const token = await verifyAccessToken(accessToken, {
      allowedClientIds: [clientId],
      requiredScopes: LOGIN_SCOPE,
      resource: YLF_PLATFORM_API_RESOURCE,
    })
    if (token.userId !== subject) {
      destination.searchParams.set('studio-login', 'forbidden')
      return destination.href
    }
    const profile = await fetchUserInfo(accessToken)
    if (profile.userId !== token.userId)
      throw new Error('Studio account subject mismatch')

    const expiresAt = token.expiresAt * 1000
    const maxAge = Math.floor((expiresAt - Date.now()) / 1000)
    if (maxAge <= 0)
      throw new Error('Studio account proof expired')

    const id = generateRandomBase64Url()
    accountSessions.delete(getCookie(event, sessionCookie) ?? '')
    storeExpiring(accountSessions, id, {
      clientId,
      expiresAt,
      profile: { avatarUrl: profile.picture, handle: profile.preferredUsername, name: profile.name ?? profile.nickname },
      subject,
    })
    setCookie(event, sessionCookie, id, { ...COOKIE_OPTIONS, maxAge })
  }
  catch {
    destination.searchParams.set('studio-login', 'failed')
  }
  return destination.href
}

export function endStudioAccountSession(event: H3Event): void {
  const { loginCookie, sessionCookie } = getSettings(event)
  loginAttempts.delete(getCookie(event, loginCookie) ?? '')
  accountSessions.delete(getCookie(event, sessionCookie) ?? '')
  deleteCookie(event, loginCookie, COOKIE_OPTIONS)
  deleteCookie(event, sessionCookie, COOKIE_OPTIONS)
}
