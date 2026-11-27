import { describe, expect, it } from 'vitest'
import {
  actionEnvelope,
  bump,
  chain,
  createTiming,
  cubicBezier,
  dampedStep,
  drop,
  ease,
  findGaps,
  LAG,
  press,
  respond,
  shake,
  sway,
} from './motion-kit.mjs'

describe('physics-based motion-kit primitives', () => {
  it('evaluates cubicBezier boundaries, monotonicity, and rejects invalid controls', () => {
    const fn = cubicBezier(0.3, 0, 0.25, 1)
    expect(fn(0)).toBe(0)
    expect(fn(1)).toBe(1)
    expect(fn(0.25)).toBeGreaterThan(0.25)
    expect(fn(0.6)).toBeGreaterThan(fn(0.3))
    expect(() => cubicBezier(-0.1, 0, 0.5, 1)).toThrow(RangeError)
  })

  it('builds monotonic createTiming curves including zero-speed holds', () => {
    const t = createTiming({
      start: 0,
      end: 10,
      knots: [
        { time: 3, progress: 0.4, speed: 0 },
        { time: 6, progress: 0.4, speed: 0 },
      ],
    })
    expect(t(-1)).toBe(0)
    expect(t(3)).toBe(0.4)
    expect(t(4.5)).toBe(0.4)
    expect(t(6)).toBe(0.4)
    expect(t(12)).toBe(1)
  })

  it('exposes role-specific easing curves with distinct profiles', () => {
    expect(ease.camera(0)).toBe(0)
    expect(ease.camera(1)).toBe(1)
    expect(ease.camera(0.25)).toBeGreaterThan(0.25)
    expect(ease.fall(0.5)).toBe(0.25)
    expect(ease.process(0.5)).toBe(0.5)
    expect(ease.leave(0.5)).toBeLessThan(0.5)
  })

  it('simulates gravity drop, contact squash-rebound, and LAG.near follower press', () => {
    const pre = drop(0.5, 1.0, 1.5, 120)
    expect(pre).toEqual({ y: -120, squash: 0, contact: false, follower: 0 })

    const mid = drop(1.25, 1.0, 1.5, 120)
    expect(mid.contact).toBe(false)
    expect(mid.y).toBe(-90)
    expect(mid.squash).toBeLessThan(0)

    const impact = drop(1.53, 1.0, 1.5, 120)
    expect(impact.contact).toBe(true)
    expect(impact.y).toBe(0)
    expect(impact.squash).toBeGreaterThan(0)
    expect(impact.follower).toBe(0)

    const delayed = drop(1.5 + LAG.near + 0.05, 1.0, 1.5, 120)
    expect(delayed.follower).toBeGreaterThan(0)
  })

  it('evaluates physical envelopes, damped overshoot, sway, press, shake, and timelines', () => {
    expect(bump(1.0, 1.0, 0.4)).toBe(0)
    expect(bump(1.2, 1.0, 0.4)).toBeCloseTo(1, 5)

    // Pre-start anticipation squashes (>0), post-start release stretches (<0)
    expect(actionEnvelope(0.95, 1.0)).toBeGreaterThan(0)
    expect(actionEnvelope(1.08, 1.0)).toBeLessThan(0)

    expect(dampedStep(0)).toBe(0)
    expect(dampedStep(0.35)).toBeGreaterThan(1)
    expect(Math.abs(sway(0.2))).toBeGreaterThan(0)
    expect(sway(2.0)).toBe(0)
    expect(press(0.05)).toBeGreaterThan(0)
    expect(Math.abs(shake(0.03))).toBeGreaterThan(0)

    const total = respond(1.2, [{ t: 1.0 }, { t: 1.1 }], dt => press(dt))
    expect(total).toBeGreaterThan(0)

    const chained = chain([
      { id: 'a', at: 1.0, dur: 0.4 },
      { id: 'b', at: 1.7, dur: 0.4 },
      { id: 'c', at: 3.5, dur: 0.4 },
    ])
    expect(chained.windows[0].end).toBeGreaterThan(chained.windows[1].start)
    expect(chained.gaps).toHaveLength(1)
    expect(findGaps(chained.windows, { minGap: 0.5 })).toEqual(chained.gaps)
  })
})
