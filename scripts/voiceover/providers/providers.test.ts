import { Buffer } from 'node:buffer'
import { describe, expect, it, vi } from 'vitest'
import { alignmentToWords, synthesizeElevenLabs } from './elevenlabs.mjs'
import { synthesizeMiniMax } from './minimax.mjs'

describe('voiceover providers', () => {
  it('decodes MiniMax hex audio and preserves its trace receipt', async () => {
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.headers).toMatchObject({ Authorization: 'Bearer test-key' })
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: 'speech-2.8-hd',
        voice_setting: { speed: 1.04, voice_id: 'Chinese_female_news' },
      })
      return new Response(JSON.stringify({
        base_resp: { status_code: 0, status_msg: 'success' },
        data: { audio: '494433' },
        extra_info: { audio_length: 3200 },
        trace_id: 'minimax-trace-1',
      }), { status: 200 })
    })

    const result = await synthesizeMiniMax({
      language: 'Chinese',
      model: 'speech-2.8-hd',
      speed: 1.04,
      text: '你好',
      voiceId: 'Chinese_female_news',
    }, { apiKey: 'test-key', fetchImpl })

    expect(result.audio).toEqual(Buffer.from('494433', 'hex'))
    expect(result).toMatchObject({ durationMs: 3200, receipt: 'minimax-trace-1', timingGranularity: 'segment' })
  })

  it('converts ElevenLabs character alignment into Chinese and Latin timing tokens', () => {
    expect(alignmentToWords({
      character_end_times_seconds: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6],
      character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.4, 0.5],
      characters: ['你', '好', '，', 'A', 'I', '。'],
    })).toEqual([
      { endMs: 100, startMs: 0, text: '你' },
      { endMs: 200, startMs: 100, text: '好' },
      { endMs: 500, startMs: 300, text: 'AI' },
    ])
  })

  it('returns ElevenLabs word timing and request receipt', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      alignment: {
        character_end_times_seconds: [0.2, 0.4],
        character_start_times_seconds: [0, 0.2],
        characters: ['你', '好'],
      },
      audio_base64: Buffer.from('audio').toString('base64'),
    }), {
      headers: { 'request-id': 'eleven-request-1' },
      status: 200,
    }))

    const result = await synthesizeElevenLabs({
      model: 'eleven_multilingual_v2',
      speed: 1,
      text: '你好',
      voiceId: 'voice-1',
    }, { apiKey: 'test-key', fetchImpl })

    expect(result).toMatchObject({ durationMs: 400, receipt: 'eleven-request-1', timingGranularity: 'word' })
    expect(result.timing).toHaveLength(2)
  })
})
