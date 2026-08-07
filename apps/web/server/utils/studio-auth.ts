import type { H3Event } from 'h3'
import {
  SsoIdentityProofError,
  verifySsoIdentityProof,
} from '@yunlefun/sso/server'
import { createError, getHeader, getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'
import { resolveStudioRequestOrigin } from '../../config/studio-runtime'
import {
  isStudioAllowedUser,
  parseStudioAllowedUserIds,
} from './studio-allowlist'

export interface StudioUser {
  avatarUrl?: string
  handle?: string
  name?: string
  uid: string
}

export interface StudioIdentityProof {
  accessToken: unknown
  identityAssertion: unknown
  nonce: unknown
}

export async function requireStudioUser(event: H3Event): Promise<StudioUser> {
  const session = await requireUserSession(event)
  const user = session.user

  if (!user?.uid) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Studio session is required',
    })
  }

  return user
}

export function assertStudioSameOrigin(event: H3Event): void {
  const config = useRuntimeConfig(event)
  const expectedOrigin = resolveStudioRequestOrigin({
    configuredOrigin: String(config.public.appOrigin || ''),
    devAuthEnabled: String(config.studioDevAuth) === 'true',
    requestOrigin: getRequestURL(event).origin,
  })
  const requestOrigin = getHeader(event, 'origin')

  if (!expectedOrigin || requestOrigin !== expectedOrigin) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Studio request origin is not allowed',
    })
  }
}

export async function verifyStudioIdentityProof(
  event: H3Event,
  proof: StudioIdentityProof,
): Promise<StudioUser> {
  const config = useRuntimeConfig(event)
  let identity

  try {
    identity = await verifySsoIdentityProof(proof, {
      appId: 'studio',
      clientId: String(config.studioSsoClientId || ''),
      cloudbaseEnvId: String(config.public.cloudbaseEnvId || ''),
      issuer: String(config.studioSsoIssuer || ''),
      jwksUrl: String(config.studioSsoJwksUrl || ''),
    })
  }
  catch (error) {
    if (!(error instanceof SsoIdentityProofError))
      throw error
    if (error.code === 'NOT_CONFIGURED') {
      throw createError({
        statusCode: 503,
        statusMessage: 'Studio SSO verification is not configured',
      })
    }
    if (error.code === 'SERVICE_UNAVAILABLE') {
      throw createError({
        statusCode: 503,
        statusMessage: 'YunLeFun SSO verification is unavailable',
      })
    }
    throw createError({
      statusCode: error.statusCode,
      statusMessage: error.message,
    })
  }

  const allowedUserIds = parseStudioAllowedUserIds(String(config.studioAllowedUserIds || ''))

  if (allowedUserIds.length === 0) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Studio personal allowlist is not configured',
    })
  }
  if (!isStudioAllowedUser(identity.userId, allowedUserIds)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Current account is not in the Studio personal allowlist',
    })
  }

  return {
    ...(identity.avatarUrl ? { avatarUrl: identity.avatarUrl } : {}),
    ...(identity.handle ? { handle: identity.handle } : {}),
    name: identity.displayName,
    uid: identity.userId,
  }
}
