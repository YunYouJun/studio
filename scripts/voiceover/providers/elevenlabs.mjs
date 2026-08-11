import { Buffer } from 'node:buffer'
import process from 'node:process'

const DEFAULT_BASE_URL = 'https://api.elevenlabs.io'
const PUNCTUATION = /[\s，。！？、；：,.!?;:"“”'‘’（）()[\]{}]/u
const LATIN_WORD = /[\w-]/u

export function alignmentToWords(alignment) {
  const characters = alignment?.characters
  const starts = alignment?.character_start_times_seconds
  const ends = alignment?.character_end_times_seconds
  if (!Array.isArray(characters) || !Array.isArray(starts) || !Array.isArray(ends))
    return []
  if (characters.length !== starts.length || characters.length !== ends.length)
    return []

  const words = []
  for (let index = 0; index < characters.length;) {
    const character = characters[index]
    if (typeof character !== 'string' || PUNCTUATION.test(character)) {
      index += 1
      continue
    }

    let endIndex = index
    if (LATIN_WORD.test(character)) {
      while (endIndex + 1 < characters.length && LATIN_WORD.test(characters[endIndex + 1]))
        endIndex += 1
    }
    const startSeconds = starts[index]
    const endSeconds = ends[endIndex]
    if (Number.isFinite(startSeconds) && Number.isFinite(endSeconds) && endSeconds > startSeconds) {
      words.push({
        endMs: Math.round(endSeconds * 1000),
        startMs: Math.round(startSeconds * 1000),
        text: characters.slice(index, endIndex + 1).join(''),
      })
    }
    index = endIndex + 1
  }
  return words
}

export async function synthesizeElevenLabs(input, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const apiKey = options.apiKey ?? process.env.ELEVENLABS_API_KEY
  if (!apiKey)
    throw new Error('ELEVENLABS_API_KEY is required for ElevenLabs voiceover generation')

  const voiceId = encodeURIComponent(input.voiceId)
  const url = `${options.baseUrl ?? process.env.ELEVENLABS_BASE_URL ?? DEFAULT_BASE_URL}/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`
  const response = await fetchImpl(url, {
    body: JSON.stringify({
      model_id: input.model,
      text: input.text,
      voice_settings: {
        speed: input.speed,
      },
    }),
    headers: {
      'Content-Type': 'application/json',
      'xi-api-key': apiKey,
    },
    method: 'POST',
  })
  const payload = await response.json().catch(() => undefined)
  if (!response.ok) {
    const message = payload?.detail?.message || payload?.detail || 'unknown provider error'
    throw new Error(`ElevenLabs TTS failed (${response.status}): ${String(message)}`)
  }
  if (typeof payload?.audio_base64 !== 'string')
    throw new Error('ElevenLabs TTS returned invalid base64 audio')

  const timing = alignmentToWords(payload.normalized_alignment ?? payload.alignment)
  const lastEndMs = timing.at(-1)?.endMs
  if (!lastEndMs)
    throw new Error('ElevenLabs TTS returned no usable alignment')

  return {
    audio: Buffer.from(payload.audio_base64, 'base64'),
    durationMs: lastEndMs,
    receipt: response.headers.get('request-id') || response.headers.get('x-request-id') || 'elevenlabs:with-timestamps',
    timing,
    timingGranularity: 'word',
  }
}
