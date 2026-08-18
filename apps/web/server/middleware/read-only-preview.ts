import { createError, defineEventHandler, getRequestURL } from 'h3'
import { useRuntimeConfig } from '#imports'

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  if (String(config.studioReadOnly) !== 'true')
    return

  const pathname = getRequestURL(event).pathname
  if (!pathname.startsWith('/api/') || pathname.startsWith('/api/session/') || READ_METHODS.has(event.method))
    return

  throw createError({
    statusCode: 403,
    statusMessage: 'Studio is running in read-only preview mode',
  })
})
