import type { H3Event } from 'h3'
import process from 'node:process'
import { createError, getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isStudioLoopbackOrigin } from '../../config/studio-runtime'
import { assertStudioSameOrigin, requireStudioUser } from './studio-auth'

export async function requireLocalCodexAccess(event: H3Event, options: { mutation?: boolean } = {}) {
  const config = useRuntimeConfig(event)
  if (
    process.env.NODE_ENV === 'production'
    || String(config.studioLocalCodex) !== 'true'
    || String(config.studioDevAuth) !== 'true'
    || !isStudioLoopbackOrigin(getRequestURL(event).origin)
  ) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  if (options.mutation)
    assertStudioSameOrigin(event)

  return requireStudioUser(event)
}
