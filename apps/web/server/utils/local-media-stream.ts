import type { H3Event } from 'h3'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createError, getHeader, sendStream, setResponseHeaders, setResponseStatus } from 'h3'
import { getPortraitMediaMimeType, parseByteRange } from './portrait-preview-media'

// Callers must first resolve an allowlisted path and verify access for this user.
export async function streamLocalMedia(event: H3Event, filePath: string) {
  const info = await stat(filePath).catch(() => undefined)
  if (!info?.isFile())
    throw createError({ statusCode: 404, statusMessage: 'Media not found' })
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
}
