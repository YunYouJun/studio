import type { RecordingCaptureSource } from '../../shared/recording-capture-types'
import { describe, expect, it } from 'vitest'
import { countSegmentTakes } from './teleprompter-progress'

const script = { revision: 687, contentHash: 'author:xiaoyun', role: 'author' }

function take(source: Partial<RecordingCaptureSource>, durationMs = 12_000) {
  return { durationMs, source: { label: '飞书主稿 687 · 试读版', ...script, ...source } }
}

describe('countSegmentTakes', () => {
  it('counts formal takes per segment for the visible script and role', () => {
    const counts = countSegmentTakes([
      take({ segmentId: 'cold-open' }),
      take({ segmentId: 'cold-open' }),
      take({ segmentId: 'girlfriend' }),
    ], script)

    expect(Object.fromEntries(counts)).toEqual({ 'cold-open': 2, 'girlfriend': 1 })
  })

  it('ignores test takes, empty captures, other roles and other script versions', () => {
    const counts = countSegmentTakes([
      take({ segmentId: 'cold-open', purpose: 'test' }),
      take({ segmentId: 'cold-open' }, 0),
      take({ segmentId: 'cold-open', role: 'xiaoyun' }),
      take({ segmentId: 'cold-open', revision: 686 }),
      take({ segmentId: 'cold-open', contentHash: 'changed' }),
      take({}),
    ], script)

    expect(counts.size).toBe(0)
  })

  it('treats numeric and string revisions from the cache as the same version', () => {
    expect(countSegmentTakes([take({ segmentId: 'cold-open', revision: '687' })], script).get('cold-open')).toBe(1)
  })
})
