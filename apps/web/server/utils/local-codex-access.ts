import type { H3Event } from 'h3'
import { createError, getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'
import { isStudioLoopbackOrigin } from '../../config/studio-runtime'
import { assertStudioSameOrigin, requireStudioUser } from './studio-auth'

export async function requireLocalCodexAccess(event: H3Event, options: { mutation?: boolean } = {}) {
  const config = useRuntimeConfig(event)
  if (
    String(config.studioLocalCodex) !== 'true'
    || !isStudioLoopbackOrigin(getRequestURL(event).origin)
  ) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  if (options.mutation)
    assertStudioSameOrigin(event)

  return requireStudioUser(event)
}
