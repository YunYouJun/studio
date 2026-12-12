import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { createError, defineEventHandler, getQuery, sendStream, setResponseHeaders } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalStillnessError, resolveStillnessArtifactPath } from '../../../utils/local-stillness'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const query = getQuery(event)
  const requested = typeof query.path === 'string' ? query.path : ''

  let filePath: string
  try {
    filePath = await resolveStillnessArtifactPath(repoRoot, requested)
  }
  catch (error) {
    if (error instanceof LocalStillnessError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({ statusCode: 403, message: 'Stillness artifact path is not allowed' })
  }

  const info = await stat(filePath).catch(() => undefined)
  if (!info?.isFile())
    throw createError({ statusCode: 404, message: 'Stillness artifact not found' })

  const contentType = extname(filePath).toLowerCase() === '.svg'
    ? 'image/svg+xml; charset=utf-8'
    : 'image/png'

  setResponseHeaders(event, {
    'Cache-Control': 'no-store',
    'Content-Length': info.size,
    'Content-Security-Policy': 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox',
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
  })

  return sendStream(event, createReadStream(filePath))
})
