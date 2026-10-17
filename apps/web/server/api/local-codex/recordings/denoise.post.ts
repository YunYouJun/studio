import { defineEventHandler, getHeader, getRequestWebStream, setResponseHeaders } from 'h3'
import { RECORDING_DENOISE_HEADERS } from '../../../../shared/recording-audio-processing'
import { requireLocalCodexAccess } from '../../../utils/local-codex-access'
import { denoiseLocalRecording } from '../../../utils/local-recording-denoise'

export default defineEventHandler(async (event) => {
  await requireLocalCodexAccess(event, { mutation: true })
  const result = await denoiseLocalRecording(getRequestWebStream(event), getHeader(event, 'content-type'))
  setResponseHeaders(event, {
    'Content-Type': 'audio/wav',
    'Content-Length': result.bytes.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    [RECORDING_DENOISE_HEADERS.originalSha256]: result.originalSha256,
    [RECORDING_DENOISE_HEADERS.processedSha256]: result.processedSha256,
    [RECORDING_DENOISE_HEADERS.durationMs]: String(result.durationMs),
    [RECORDING_DENOISE_HEADERS.recipe]: result.recipe,
  })
  return result.bytes
})
