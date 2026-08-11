import { Buffer } from 'node:buffer'
import process from 'node:process'

const DEFAULT_BASE_URL = 'https://api.minimaxi.com'

function asProviderError(payload, status) {
  const code = payload?.base_resp?.status_code
  const message = payload?.base_resp?.status_msg
  return new Error(`MiniMax TTS failed (${code ?? status}): ${message || 'unknown provider error'}`)
}

export async function synthesizeMiniMax(input, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const apiKey = options.apiKey ?? process.env.MINIMAX_API_KEY
  if (!apiKey)
    throw new Error('MINIMAX_API_KEY is required for MiniMax voiceover generation')

  const response = await fetchImpl(`${options.baseUrl ?? process.env.MINIMAX_BASE_URL ?? DEFAULT_BASE_URL}/v1/t2a_v2`, {
    body: JSON.stringify({
      audio_setting: {
        bitrate: 128000,
        channel: 1,
        format: 'mp3',
        sample_rate: 32000,
      },
      language_boost: input.language ?? 'Chinese',
      model: input.model,
      output_format: 'hex',
      stream: false,
      text: input.text,
      voice_setting: {
        pitch: 0,
        speed: input.speed,
        voice_id: input.voiceId,
        vol: 1,
      },
    }),
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    method: 'POST',
  })
  const payload = await response.json().catch(() => undefined)
  if (!response.ok || payload?.base_resp?.status_code !== 0)
    throw asProviderError(payload, response.status)

  const audioHex = payload?.data?.audio
  const durationMs = payload?.extra_info?.audio_length
  if (typeof audioHex !== 'string' || !/^(?:[a-f\d]{2})+$/i.test(audioHex))
    throw new Error('MiniMax TTS returned invalid hex audio')
  if (!Number.isFinite(durationMs) || durationMs <= 0)
    throw new Error('MiniMax TTS returned an invalid audio duration')

  return {
    audio: Buffer.from(audioHex, 'hex'),
    durationMs: Math.round(durationMs),
    receipt: payload.trace_id || response.headers.get('x-request-id') || 'minimax:t2a_v2',
    timing: [{ endMs: Math.round(durationMs), startMs: 0, text: input.text }],
    timingGranularity: 'segment',
  }
}
