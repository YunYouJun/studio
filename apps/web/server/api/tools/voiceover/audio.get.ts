import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createError, defineEventHandler, getHeader, getQuery, sendStream, setResponseHeaders, setResponseStatus } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalVoiceoverError, resolveVoiceoverClipAudioPath, voiceoverBackend } from '../../../utils/local-voiceover'
import { parseByteRange } from '../../../utils/portrait-preview-media'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const query = getQuery(event)
  const spec = typeof query.spec === 'string' ? query.spec : ''
  const clip = typeof query.clip === 'string' ? query.clip : ''

  let filePath: string
  try {
    filePath = await resolveVoiceoverClipAudioPath(repoRoot, spec, clip, voiceoverBackend(query.backend), typeof query.candidate === 'string' ? query.candidate : undefined)
  }
  catch (error) {
    if (error instanceof LocalVoiceoverError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({ statusCode: 403, message: 'Voiceover audio path is not allowed' })
  }

  const info = await stat(filePath).catch(() => undefined)
  if (!info?.isFile())
    throw createError({ statusCode: 404, message: 'Voiceover clip audio not found' })

  const totalSize = info.size
  let range: { start: number, end: number } | undefined
  try {
    range = parseByteRange(getHeader(event, 'range'), totalSize)
  }
  catch {
    setResponseHeaders(event, { 'Content-Range': `bytes */${totalSize}` })
    throw createError({ statusCode: 416, message: 'Invalid audio range' })
  }

  if (range) {
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'Content-Range': `bytes ${range.start}-${range.end}/${totalSize}` })
  }
  setResponseHeaders(event, {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
    'Content-Length': range ? range.end - range.start + 1 : totalSize,
    'Content-Type': 'audio/wav',
    'X-Content-Type-Options': 'nosniff',
  })

  return sendStream(event, createReadStream(filePath, range ? { start: range.start, end: range.end } : undefined))
})
