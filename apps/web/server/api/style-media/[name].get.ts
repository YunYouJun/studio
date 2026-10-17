import { createError, defineEventHandler, getHeader, getRouterParam, setResponseHeaders, setResponseStatus } from 'h3'
import { useRuntimeConfig } from '#imports'
import { parseCreatorStyleRange, readCreatorStyleMedia } from '../../utils/creator-style-media'
import { requireStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  // Local calibration artifacts are never bundled or served by a deployed build.
  if (!import.meta.dev)
    throw createError({ statusCode: 404, statusMessage: 'Local style media is unavailable' })
  await requireStudioUser(event)
  const config = useRuntimeConfig(event)
  const media = await readCreatorStyleMedia(String(config.studioRepositoryRoot), getRouterParam(event, 'name') ?? '')
    .catch(() => { throw createError({ statusCode: 404, statusMessage: 'Style media is unavailable' }) })
  let range
  try {
    range = parseCreatorStyleRange(getHeader(event, 'range'), media.bytes.length)
  }
  catch {
    setResponseHeaders(event, { 'Content-Range': `bytes */${media.bytes.length}` })
    throw createError({ statusCode: 416, statusMessage: 'Invalid media range' })
  }
  const bytes = range ? media.bytes.subarray(range.start, range.end + 1) : media.bytes
  if (range) {
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'Content-Range': `bytes ${range.start}-${range.end}/${media.bytes.length}` })
  }
  setResponseHeaders(event, {
    'Content-Type': media.contentType,
    'Content-Length': bytes.length,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600, immutable',
    'X-Content-Type-Options': 'nosniff',
  })
  return bytes
})
