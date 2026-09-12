import { describe, expect, it, vi } from 'vitest'
import { studioUploadContentType } from './useDriveUpload'

vi.mock('#imports', () => ({ useUserSession: vi.fn() }))

describe('studioUploadContentType', () => {
  it('fills browser MIME gaps for recording transcripts', () => {
    expect(studioUploadContentType({ name: 'take-01.srt', type: '' })).toBe('application/x-subrip')
    expect(studioUploadContentType({ name: 'take-01.vtt', type: '' })).toBe('text/vtt')
    expect(studioUploadContentType({ name: 'receipt.json', type: '' })).toBe('application/json')
    expect(studioUploadContentType({ name: 'narration.wav', type: 'audio/WAV' })).toBe('audio/wav')
  })
  it.each([
    ['开场.M4A', 'audio/mp4'],
    ['take.wav', 'audio/wav'],
    ['take.mp3', 'audio/mpeg'],
    ['take.aac', 'audio/aac'],
    ['take.flac', 'audio/flac'],
    ['take.ogg', 'audio/ogg'],
    ['take.webm', 'audio/webm'],
    ['captions.srt', 'application/x-subrip'],
    ['unknown', 'application/octet-stream'],
  ])('supplies a fallback for %s', (name, expected) => {
    expect(studioUploadContentType({ name, type: '' })).toBe(expected)
  })

  it('preserves the browser MIME type', () => {
    expect(studioUploadContentType({ name: 'take.m4a', type: 'audio/x-m4a' })).toBe('audio/x-m4a')
  })
})
