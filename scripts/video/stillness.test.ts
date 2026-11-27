import { describe, expect, it } from 'vitest'
import { cutCandidates, keptStructure, scoreStillness, STILLNESS_DEFAULTS } from './stillness.mjs'

function makeFrames(totalFrames, makeValue) {
  const size = STILLNESS_DEFAULTS.compWidth * STILLNESS_DEFAULTS.compHeight
  return Array.from({ length: totalFrames }, (_, idx) => {
    const buf = new Uint8Array(size)
    buf.fill(makeValue(idx))
    return buf
  })
}

describe('renderer-neutral stillness diagnostics', () => {
  it('passes active footage with changing composition and registered chapter cuts', () => {
    const area = [0, ...Array.from({ length: 180 }).fill(3.5)]
    // 6s at 10fps -> change coarse luma every 5 frames (0.5s)
    const comp = {
      fps: 10,
      width: 32,
      height: 18,
      frames: makeFrames(60, idx => (Math.floor(idx / 5) % 2 === 0 ? 40 : 120)),
    }
    const cuts = [{ t: 3.0, changedPct: 45, keptPct: 12 }]
    const res = scoreStillness({ area, fps: 30, comp, cuts, allowedCuts: [3.0] })
    expect(res.status).toBe('通过')
    expect(res.measured.ratio).toBe(0)
    expect(res.measured.composition?.holdShare).toBe(0)
    expect(res.measured.cuts?.[0]?.registered).toBe(true)
  })

  it('fails high still ratios and long still segments unless exempted by reading windows', () => {
    // 5 seconds @ 30fps, completely still from 1s..4.5s (105 frames)
    const area = [0, ...Array.from({ length: 150 }, (_, i) => (i >= 30 && i < 135 ? 0.1 : 4.0))]
    const failed = scoreStillness({ area, fps: 30 })
    expect(failed.status).toBe('未通过')
    expect(failed.measured.ratio).toBeGreaterThan(0.5)
    expect(failed.measured.longestSec).toBeGreaterThan(2)

    const exempted = scoreStillness({ area, fps: 30, readings: [{ t0: 1.0, t1: 4.5 }] })
    expect(exempted.status).toBe('通过')
    expect(exempted.measured.ratio).toBe(0)
  })

  it('catches coarse 32x18 composition holds even when tiny pixel area stays active', () => {
    // 6 seconds @ 30fps with constant 2% fine flicker, but static coarse 32x18 composition
    const area = [0, ...Array.from({ length: 180 }).fill(2.0)]
    const comp = {
      fps: 10,
      width: 32,
      height: 18,
      frames: makeFrames(60, () => 90),
    }
    const res = scoreStillness({ area, fps: 30, comp })
    expect(res.status).toBe('未通过')
    expect(res.measured.composition?.holdShare).toBe(1)
    expect(res.measured.composition?.longestHoldSec).toBe(6)
    expect(res.reasons.some(msg => msg.includes('构图'))).toBe(true)
  })

  it('detects cut candidates, measures kept edges, and flags unregistered intra-chapter cuts', () => {
    const area = [0, 1, 1, 1, 1, 24, 1, 1, 1, 1]
    expect(cutCandidates(area)).toEqual([5])

    const width = 20
    const height = 20
    const prev = new Uint8Array(width * height).fill(20)
    // Strong vertical edge down the middle of prev
    for (let y = 0; y < height; y++) {
      for (let x = 10; x < width; x++)
        prev[y * width + x] = 200
    }
    expect(keptStructure(prev, prev, { width, height })).toBe(1)

    // Replace frame with uniform background -> edges disappear (<30%)
    const blankNext = new Uint8Array(width * height).fill(120)
    expect(keptStructure(prev, blankNext, { width, height })).toBe(0)

    const cuts = [{ t: 2.0, changedPct: 30, keptPct: 10 }]
    const unregistered = scoreStillness({ area, fps: 30, cuts, allowedCuts: [] })
    expect(unregistered.status).toBe('未通过')
    expect(unregistered.reasons.some(msg => msg.includes('一帧换场'))).toBe(true)

    const registered = scoreStillness({ area, fps: 30, cuts, allowedCuts: [2.0] })
    expect(registered.status).toBe('通过')
    expect(registered.measured.cuts?.[0]?.registered).toBe(true)
  })
})
