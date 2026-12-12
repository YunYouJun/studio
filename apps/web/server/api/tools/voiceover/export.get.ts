import { createReadStream } from 'node:fs'
import { createError, defineEventHandler, getQuery, sendStream, setResponseHeaders } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalVoiceoverError, resolveVoiceoverExport, voiceoverBackend } from '../../../utils/local-voiceover'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  const root = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const { spec, backend, format } = getQuery(event)
  try {
    const file = await resolveVoiceoverExport(root, typeof spec === 'string' ? spec : '', voiceoverBackend(backend), format)
    setResponseHeaders(event, {
      'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="${format === 'srt' ? 'voiceover.srt' : 'voice-manifest.json'}"`,
      'Content-Type': 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    })
    return sendStream(event, createReadStream(file))
  }
  catch (error) {
    if (error instanceof LocalVoiceoverError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw error
  }
})
