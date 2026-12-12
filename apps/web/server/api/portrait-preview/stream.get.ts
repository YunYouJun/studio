import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createError, defineEventHandler, getHeader, getQuery, sendStream, setResponseHeaders, setResponseStatus } from 'h3'
import { useRuntimeConfig } from '#imports'
import {
  getPortraitMediaMimeType,
  parseByteRange,
  PortraitPreviewMediaError,
  resolvePortraitPreviewMediaPath,
} from '../../utils/portrait-preview-media'
import { requireStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const query = getQuery(event)
  const requested = typeof query.path === 'string' ? query.path : ''

  let filePath: string
  try {
    filePath = await resolvePortraitPreviewMediaPath(repoRoot, requested)
  }
  catch (error) {
    if (error instanceof PortraitPreviewMediaError && error.code === 'not-found')
      throw createError({ statusCode: 404, statusMessage: 'Portrait preview media not found' })
    throw createError({ statusCode: 403, statusMessage: 'Portrait preview media path is not allowed' })
  }

  const info = await stat(filePath).catch(() => undefined)
  if (!info?.isFile())
    throw createError({ statusCode: 404, statusMessage: 'Portrait preview media not found' })
  const totalSize = info.size

  let range: { start: number, end: number } | undefined
  try {
    range = parseByteRange(getHeader(event, 'range'), totalSize)
  }
  catch {
    setResponseHeaders(event, { 'Content-Range': `bytes */${totalSize}` })
    throw createError({ statusCode: 416, statusMessage: 'Invalid media range' })
  }

  if (range) {
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'Content-Range': `bytes ${range.start}-${range.end}/${totalSize}` })
  }
  setResponseHeaders(event, {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'Content-Length': range ? range.end - range.start + 1 : totalSize,
    'Content-Type': getPortraitMediaMimeType(filePath),
    'X-Content-Type-Options': 'nosniff',
  })

  // Stream from disk; never buffer large renders in memory.
  const stream = createReadStream(filePath, range ? { start: range.start, end: range.end } : undefined)
  return sendStream(event, stream)
})
