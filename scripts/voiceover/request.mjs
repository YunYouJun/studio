const PROVIDER_DEFAULTS = {
  elevenlabs: 'eleven_multilingual_v2',
  minimax: 'speech-2.8-hd',
}

function assertNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new Error(`${field} must be a non-empty string`)
}

export function validateVoiceoverRequest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('request must be an object')
  if (value.schemaVersion !== 1)
    throw new Error('request.schemaVersion must be 1')
  assertNonEmptyString(value.campaignId, 'request.campaignId')
  if (!Number.isInteger(value.sourceRevision) || value.sourceRevision < 1)
    throw new Error('request.sourceRevision must be a positive integer')
  if (!Object.hasOwn(PROVIDER_DEFAULTS, value.provider))
    throw new Error('request.provider must be minimax or elevenlabs')
  if (!value.voice || typeof value.voice !== 'object' || Array.isArray(value.voice))
    throw new Error('request.voice must be an object')
  assertNonEmptyString(value.voice.id, 'request.voice.id')
  if (!['cloned', 'preset'].includes(value.voice.kind))
    throw new Error('request.voice.kind must be cloned or preset')
  if (value.voice.kind === 'cloned')
    assertNonEmptyString(value.voice.consentRef, 'request.voice.consentRef')
  if (value.voice.kind === 'preset' && value.voice.consentRef !== undefined)
    throw new Error('request.voice.consentRef is only valid for cloned voices')
  const speed = value.speed ?? 1
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2)
    throw new Error('request.speed must be between 0.5 and 2')
  if (!Array.isArray(value.lines) || value.lines.length === 0)
    throw new Error('request.lines must be a non-empty array')

  const lineIds = new Set()
  const lines = value.lines.map((line, index) => {
    if (!line || typeof line !== 'object' || Array.isArray(line))
      throw new Error(`request.lines[${index}] must be an object`)
    assertNonEmptyString(line.id, `request.lines[${index}].id`)
    assertNonEmptyString(line.text, `request.lines[${index}].text`)
    if (lineIds.has(line.id))
      throw new Error('request.lines ids must be unique')
    lineIds.add(line.id)
    if (line.startMs !== undefined && (!Number.isInteger(line.startMs) || line.startMs < 0))
      throw new Error(`request.lines[${index}].startMs must be a non-negative integer`)
    return {
      id: line.id,
      ...(line.startMs === undefined ? {} : { startMs: line.startMs }),
      text: line.text,
    }
  })

  return {
    campaignId: value.campaignId,
    language: value.language ?? 'Chinese',
    lines,
    model: value.model ?? PROVIDER_DEFAULTS[value.provider],
    provider: value.provider,
    schemaVersion: 1,
    sourceRevision: value.sourceRevision,
    speed,
    voice: {
      ...(value.voice.consentRef ? { consentRef: value.voice.consentRef } : {}),
      id: value.voice.id,
      kind: value.voice.kind,
    },
  }
}
