const PROFILES = ['camera-clean', 'inspect-only', 'narration-clean', 'screen-proxy']
const ROLES = ['camera', 'narration', 'screen']

function assertNonEmptyString(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new Error(`${field} must be a non-empty string`)
}

function assertMaxLength(value, max, field) {
  if (value.trim().length > max)
    throw new Error(`${field} must contain at most ${max} characters`)
}

function validateTrim(value) {
  if (value === undefined)
    return undefined
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('request.trim must be an object')
  const startMs = value.startMs ?? 0
  if (!Number.isInteger(startMs) || startMs < 0)
    throw new Error('request.trim.startMs must be a non-negative integer')
  if (!Number.isInteger(value.endMs) || value.endMs <= startMs)
    throw new Error('request.trim.endMs must be an integer greater than startMs')
  return { endMs: value.endMs, startMs }
}

export function validateRecordingRequest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('request must be an object')
  if (value.schemaVersion !== 1)
    throw new Error('request.schemaVersion must be 1')
  assertNonEmptyString(value.campaignId, 'request.campaignId')
  assertNonEmptyString(value.takeId, 'request.takeId')
  assertNonEmptyString(value.input, 'request.input')
  assertMaxLength(value.campaignId, 96, 'request.campaignId')
  assertMaxLength(value.takeId, 160, 'request.takeId')
  if (!Number.isInteger(value.sourceRevision) || value.sourceRevision < 1)
    throw new Error('request.sourceRevision must be a positive integer')
  if (!ROLES.includes(value.role))
    throw new Error('request.role must be camera, narration, or screen')
  if (!PROFILES.includes(value.profile))
    throw new Error(`request.profile must be ${PROFILES.join(', ')}`)
  if (value.role === 'narration' && ['camera-clean', 'screen-proxy'].includes(value.profile))
    throw new Error(`request.profile ${value.profile} is incompatible with narration`)
  if (value.role !== 'narration' && value.profile === 'narration-clean')
    throw new Error('request.profile narration-clean is only valid for narration')
  if (value.role === 'screen' && value.profile === 'camera-clean')
    throw new Error('request.profile camera-clean is only valid for camera')
  if (value.role === 'camera' && value.profile === 'screen-proxy')
    throw new Error('request.profile screen-proxy is only valid for screen')
  if (value.profile === 'inspect-only' && value.trim !== undefined)
    throw new Error('request.trim is not valid with inspect-only')
  if (value.transcribe !== undefined && typeof value.transcribe !== 'boolean')
    throw new Error('request.transcribe must be a boolean')
  if (value.label !== undefined) {
    assertNonEmptyString(value.label, 'request.label')
    assertMaxLength(value.label, 100, 'request.label')
  }
  if (value.language !== undefined) {
    assertNonEmptyString(value.language, 'request.language')
    assertMaxLength(value.language, 32, 'request.language')
  }
  const trim = validateTrim(value.trim)

  return {
    campaignId: value.campaignId.trim(),
    input: value.input,
    label: value.label?.trim() ?? `${value.role} ${value.takeId}`,
    language: value.language?.trim() ?? 'zh',
    profile: value.profile,
    role: value.role,
    schemaVersion: 1,
    sourceRevision: value.sourceRevision,
    takeId: value.takeId.trim(),
    transcribe: value.transcribe ?? false,
    ...(trim ? { trim } : {}),
  }
}
