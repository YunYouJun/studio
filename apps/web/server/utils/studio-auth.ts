import type { H3Event } from 'h3'
import type { StudioUser } from '../../shared/local-user'
import { randomBytes } from 'node:crypto'
import { createError, getHeader, getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isValidStudioAutomationToken } from '../../config/studio-automation'
import { isStudioLoopbackOrigin } from '../../config/studio-runtime'
import { resolveStudioLocalUser } from '../../shared/local-user'
import { getStudioAccountUser } from './studio-account'

export interface StudioPlanningActor {
  source: 'automation' | 'session'
  user: StudioUser
}

function requireStudioAccessOrigin(event: H3Event): string {
  const requestOrigin = getRequestURL(event).origin
  if (!isStudioLoopbackOrigin(requestOrigin)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Studio is only accessible from localhost',
    })
  }
  const config = useRuntimeConfig(event)
  if (String(config.public.studioAuthEnabled) === 'true' && requestOrigin !== config.public.appOrigin)
    throw createError({ statusCode: 403, statusMessage: 'Use the configured Studio account origin' })
  return requestOrigin
}

export function getStudioUser(event: H3Event): StudioUser | null {
  requireStudioAccessOrigin(event)
  const { public: config } = useRuntimeConfig(event)
  const localUser = resolveStudioLocalUser(config.studioUserId)
  if (String(config.studioAuthEnabled) !== 'true')
    return localUser

  return getStudioAccountUser(event, localUser.uid)
}

export async function requireStudioUser(event: H3Event): Promise<StudioUser> {
  const user = getStudioUser(event)
  if (!user)
    throw createError({ statusCode: 401, statusMessage: 'Studio account sign-in is required' })
  return user
}

export async function requireStudioPlanningActor(event: H3Event): Promise<StudioPlanningActor> {
  const authorization = getHeader(event, 'authorization') ?? ''
  if (authorization.startsWith('Bearer ')) {
    requireStudioAccessOrigin(event)
    const config = useRuntimeConfig(event)
    const expectedToken = String(config.studioAutomationToken || '')
    const presentedToken = authorization.slice('Bearer '.length)
    if (!isValidStudioAutomationToken(presentedToken, expectedToken)) {
      throw createError({ statusCode: 401, statusMessage: 'Studio automation token is invalid' })
    }
    const configuredUserId = String(config.studioAutomationUserId || '').trim()
    return {
      source: 'automation',
      user: { uid: configuredUserId || resolveStudioLocalUser(config.public.studioUserId).uid },
    }
  }

  assertStudioSameOrigin(event)
  return { source: 'session', user: await requireStudioUser(event) }
}

export function assertStudioSameOrigin(event: H3Event): void {
  const expectedOrigin = requireStudioAccessOrigin(event)
  if (getHeader(event, 'origin') !== expectedOrigin) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Studio request origin is not allowed',
    })
  }
}

// A built-in MCP instance belongs to the signed-in local Studio, not a separately
// configured planning bot. Its process-local credential is valid on this route only.
export function localReleaseToken() {
  const scope = globalThis as typeof globalThis & { __studioReleaseToken?: string }
  scope.__studioReleaseToken ??= randomBytes(32).toString('base64url')
  return scope.__studioReleaseToken
}

export async function requireReleaseUser(event: H3Event): Promise<StudioUser> {
  const config = useRuntimeConfig(event)
  const auth = getHeader(event, 'authorization') ?? ''
  if (String(config.studioLocalCodex) === 'true' && auth.startsWith('Bearer ')
    && isValidStudioAutomationToken(auth.slice(7), localReleaseToken())) {
    requireStudioAccessOrigin(event)
    return resolveStudioLocalUser(config.public.studioUserId)
  }
  return (await requireStudioPlanningActor(event)).user
}
