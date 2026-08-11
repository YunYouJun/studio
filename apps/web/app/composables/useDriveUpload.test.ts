import { describe, expect, it } from 'vitest'
import { studioUploadContentType } from './useDriveUpload'

describe('studio Drive upload MIME projection', () => {
  it('fills browser MIME gaps for recording transcripts', () => {
    expect(studioUploadContentType({ name: 'take-01.srt', type: '' })).toBe('application/x-subrip')
    expect(studioUploadContentType({ name: 'take-01.vtt', type: '' })).toBe('text/vtt')
    expect(studioUploadContentType({ name: 'receipt.json', type: '' })).toBe('application/json')
    expect(studioUploadContentType({ name: 'narration.wav', type: 'audio/WAV' })).toBe('audio/wav')
  })
})
