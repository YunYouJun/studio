import { describe, expect, it } from 'vitest'
import { buildVoiceoverReceipt } from './build-receipt.mjs'
import { validateVoiceoverRequest } from './request.mjs'

describe('voiceover request and receipt', () => {
  it('applies the production MiniMax default without accepting a clone lacking consent', () => {
    expect(validateVoiceoverRequest({
      campaignId: 'ak-ui-launch',
      lines: [{ id: 'beat-1', text: '第一段' }],
      provider: 'minimax',
      schemaVersion: 1,
      sourceRevision: 3,
      voice: { id: 'presenter-female', kind: 'preset' },
    })).toMatchObject({ model: 'speech-2.8-hd', speed: 1 })

    expect(() => validateVoiceoverRequest({
      campaignId: 'ak-ui-launch',
      lines: [{ id: 'beat-1', text: '第一段' }],
      provider: 'elevenlabs',
      schemaVersion: 1,
      sourceRevision: 3,
      voice: { id: 'my-clone', kind: 'cloned' },
    })).toThrow('request.voice.consentRef')
  })

  it('builds the Studio import payload only from a Drive asset reference', () => {
    const receipt = buildVoiceoverReceipt({
      campaignId: 'ak-ui-launch',
      durationMs: 4200,
      kind: 'voiceover-generation-draft',
      provider: {
        id: 'minimax',
        model: 'speech-2.8-hd',
        receipt: `minimax:sha256:${'f'.repeat(64)}`,
        speed: 1.04,
        voiceId: 'presenter-female',
        voiceKind: 'preset',
      },
      schemaVersion: 1,
      sourceRevision: 3,
      timing: {
        granularity: 'segment',
        words: [{ endMs: 4200, startMs: 0, text: '第一段' }],
      },
      warnings: [],
    }, {
      assetId: 'drive-ak-ui-voiceover',
      sha256: 'A'.repeat(64),
    })

    expect(receipt.audio).toEqual({
      assetId: 'drive-ak-ui-voiceover',
      kind: 'audio',
      label: 'AI voiceover',
      provider: 'drive',
      sha256: 'a'.repeat(64),
    })
  })
})
