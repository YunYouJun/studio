import type { H3Event } from 'h3'
import { createError, getHeader, getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isValidStudioAutomationToken } from '../../config/studio-automation'
import { isStudioLoopbackOrigin, resolveStudioRequestOrigin } from '../../config/studio-runtime'
import {
  STUDIO_LOCAL_USER_HANDLE,
  STUDIO_LOCAL_USER_ID,
  STUDIO_LOCAL_USER_NAME,
} from '../../shared/local-user'

export interface StudioUser {
  avatarUrl?: string
  handle?: string
  name?: string
  uid: string
}

export interface StudioPlanningActor {
  source: 'automation' | 'session'
  user: StudioUser
}

function getLocalUser(event: H3Event): StudioUser {
  const config = useRuntimeConfig(event)
  const uid = String(config.public?.studioUserId || '').trim() || STUDIO_LOCAL_USER_ID
  return {
    handle: STUDIO_LOCAL_USER_HANDLE,
    name: STUDIO_LOCAL_USER_NAME,
    uid,
  }
}

export async function requireStudioUser(event: H3Event): Promise<StudioUser> {
  if (!isStudioLoopbackOrigin(getRequestURL(event).origin)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Studio is only accessible from localhost',
    })
  }
  return getLocalUser(event)
}

export async function requireStudioPlanningActor(event: H3Event): Promise<StudioPlanningActor> {
  const authorization = getHeader(event, 'authorization') ?? ''
  if (authorization.startsWith('Bearer ')) {
    if (!isStudioLoopbackOrigin(getRequestURL(event).origin)) {
      throw createError({ statusCode: 403, statusMessage: 'Studio is only accessible from localhost' })
    }
    const config = useRuntimeConfig(event)
    const expectedToken = String(config.studioAutomationToken || '')
    const presentedToken = authorization.slice('Bearer '.length)
    if (!isValidStudioAutomationToken(presentedToken, expectedToken)) {
      throw createError({ statusCode: 401, statusMessage: 'Studio automation token is invalid' })
    }
    const configuredUserId = String(config.studioAutomationUserId || '').trim()
    return {
      source: 'automation',
      user: { uid: configuredUserId || getLocalUser(event).uid },
    }
  }

  assertStudioSameOrigin(event)
  return { source: 'session', user: await requireStudioUser(event) }
}

export function assertStudioSameOrigin(event: H3Event): void {
  const config = useRuntimeConfig(event)
  const requestUrlOrigin = getRequestURL(event).origin
  if (!isStudioLoopbackOrigin(requestUrlOrigin)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Studio request origin is not allowed',
    })
  }

  const expectedOrigin = resolveStudioRequestOrigin({
    configuredOrigin: String(config.public?.appOrigin || ''),
    requestOrigin: requestUrlOrigin,
  })
  const requestOrigin = getHeader(event, 'origin')

  if (!expectedOrigin || requestOrigin !== expectedOrigin) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Studio request origin is not allowed',
    })
  }
}
