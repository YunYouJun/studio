// SPDX-License-Identifier: MIT
// Copyright (c) 2026 一只桌子 (Table-VideoSOP) & table-video contributors
// Adapted for YunYouJun/studio from duoduoler-ops/Table-VideoSOP
// (assets/motion/production-core/{timing,motion-kit}.cjs at commit 4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80).
// Universal physics-inspired motion defaults and timing curves in seconds.

export const clamp01 = x => Math.max(0, Math.min(1, x))

function finite(n, name) {
  if (!Number.isFinite(n))
    throw new TypeError(`${name} must be finite`)
  return n
}

export function cubicBezier(x1, y1, x2, y2) {
  ;[x1, y1, x2, y2].forEach((v, i) => finite(v, `bezier control ${i}`))
  if ([x1, x2].some(v => v < 0 || v > 1))
    throw new RangeError('Bezier time controls must be in [0,1]')
  const value = (u, a, b) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3
  return (progress) => {
    const p = clamp01(finite(progress, 'progress'))
    if (p === 0 || p === 1)
      return p
    let lo = 0
    let hi = 1
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2
      if (value(mid, x1, x2) < p)
        lo = mid
      else
        hi = mid
    }
    return value((lo + hi) / 2, y1, y2)
  }
}

export function smootherstep(p) {
  const x = clamp01(finite(p, 'progress'))
  return clamp01(x ** 3 * (x * (x * 6 - 15) + 10))
}

function hermite(p0, p1, m0, m1, h, u) {
  return (2 * u ** 3 - 3 * u ** 2 + 1) * p0
    + (u ** 3 - 2 * u ** 2 + u) * h * m0
    + (-2 * u ** 3 + 3 * u ** 2) * p1
    + (u ** 3 - u ** 2) * h * m1
}

export function createTiming({ start, end, knots = [] }) {
  finite(start, 'start')
  finite(end, 'end')
  if (end <= start)
    throw new RangeError('end must be later than start')
  if (!Array.isArray(knots))
    throw new TypeError('knots must be an array')
  const points = knots.map(k => ({
    time: finite(k.time, 'knot.time'),
    progress: finite(k.progress, 'knot.progress'),
    speed: k.speed,
  }))
  if (!points.length || points[0].time > start)
    points.unshift({ time: start, progress: 0 })
  if (points[points.length - 1].time < end)
    points.push({ time: end, progress: 1 })
  if (points[0].time !== start || points[0].progress !== 0 || points.at(-1).time !== end || points.at(-1).progress !== 1)
    throw new RangeError('timing must start at progress 0 and end at progress 1')

  const h = []
  const d = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.progress < 0 || p.progress > 1)
      throw new RangeError('knot.progress must be in [0,1]')
    if (p.speed !== undefined && (!Number.isFinite(p.speed) || p.speed < 0))
      throw new RangeError('knot.speed must be finite and nonnegative')
    if (i) {
      const a = points[i - 1]
      if (p.time <= a.time || p.progress < a.progress)
        throw new RangeError('knots need increasing times and nondecreasing progress')
      h.push(p.time - a.time)
      d.push((p.progress - a.progress) / h.at(-1))
    }
  }
  const slopes = points.map((p, i) => {
    if (p.speed !== undefined)
      return p.speed
    if (i === 0 || i === points.length - 1 || d[i - 1] === 0 || d[i] === 0)
      return 0
    const w1 = 2 * h[i] + h[i - 1]
    const w2 = h[i] + 2 * h[i - 1]
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
  })
  for (let i = 0; i < d.length; i++) {
    if (d[i] === 0) {
      if (slopes[i] || slopes[i + 1])
        throw new RangeError('a hold requires zero speed at both boundaries')
    }
    else {
      const length = Math.hypot(slopes[i] / d[i], slopes[i + 1] / d[i])
      if (length > 3 + 1e-12) {
        if (points[i].speed !== undefined || points[i + 1].speed !== undefined)
          throw new RangeError('explicit speed would overshoot a timing segment')
        const factor = 3 / length
        slopes[i] *= factor
        slopes[i + 1] *= factor
      }
    }
  }
  const at = (time) => {
    finite(time, 'time')
    if (time <= start)
      return 0
    if (time >= end)
      return 1
    let lo = 0
    let hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid].time <= time)
        lo = mid
      else
        hi = mid
    }
    return clamp01(hermite(points[lo].progress, points[hi].progress, slopes[lo], slopes[hi], h[lo], (time - points[lo].time) / h[lo]))
  }
  at.knots = points.map((p, i) => ({ ...p, speed: slopes[i] }))
  return at
}

export const window01 = (t, start, end) => clamp01((t - start) / (end - start))

// 按职责选缓动：不拿同一条曲线包办所有动作。
export const ease = {
  // 镜头推、拉、摇、移：起步果断，后段长收尾。
  camera: cubicBezier(0.3, 0, 0.25, 1),
  push: cubicBezier(0.35, 0.1, 0.25, 1),
  // 出现、到位。
  reveal: cubicBezier(0.16, 1, 0.3, 1),
  // 转交、快速归位：主要看落点。
  travel: cubicBezier(0.22, 0.72, 0.22, 1),
  // 过程本身要被看清的动作，如搜索、剥离、展开、收缩。
  process: p => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  // 离场：加速离开。
  leave: cubicBezier(0.5, 0, 0.75, 0.4),
  // 重力下落。
  fall: p => p * p,
}

// 原因发生后，附属件晚多少秒响应（按 60fps 计）。
export const LAG = { near: 3 / 60, mid: 5 / 60, far: 7 / 60 }

export const seg = (t, start, end, e = ease.process) => e(window01(t, start, end))

// 单次鼓包：start 开始，持续 dur 秒，0→1→0。
export function bump(t, start, dur) {
  const u = (t - start) / dur
  return u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0
}

// 受力阶跃：从 0 走到 1，带一次过冲再回落（ζ=0.55，ω=9.5）。
export function dampedStep(dt, { zeta = 0.55, omega = 9.5 } = {}) {
  if (dt <= 0)
    return 0
  const wd = omega * Math.sqrt(1 - zeta * zeta)
  return 1 - Math.exp(-zeta * omega * dt) * (Math.cos(wd * dt) + (zeta * omega) / wd * Math.sin(wd * dt))
}

// 余摆：受力后来回摆几下逐渐停住（1.4Hz，exp(−3.2t)）。
export function sway(dt, { hz = 1.4, decay = 3.2, span = 1.4 } = {}) {
  return dt > 0 && dt < span ? Math.sin(dt * 2 * Math.PI * hz) * Math.exp(-dt * decay) : 0
}

// 接触下压：接触后 0.05 秒压到底，然后指数回弹。
export function press(dt, { rise = 0.05, tau = 0.11, span = 0.5 } = {}) {
  return dt > 0 && dt < span ? Math.sin((Math.min(1, dt / rise) * Math.PI) / 2) * Math.exp(-dt / tau) : 0
}

// 落地震动：只用于有分量的接触，0.34 秒内衰减完。
export function shake(dt, { hz = 9, decay = 11, span = 0.34 } = {}) {
  return dt > 0 && dt < span ? Math.sin(dt * 2 * Math.PI * hz) * Math.exp(-dt * decay) : 0
}

// 把一串事件引起的反应叠加起来。
export function respond(t, events, fn, { lag = LAG.near } = {}) {
  let sum = 0
  for (const e of events) {
    const dt = t - e.t - lag
    if (dt > 0)
      sum += fn(dt, e)
  }
  return sum
}

// 动作包络：预备（反向压缩）→ 放出（拉伸）→ 一次小回正。正数为压缩，负数为拉伸。
export function actionEnvelope(t, start, { anticipation = 0.14, release = 0.16, squash = 0.07, stretch = 0.05, settle = 0.02 } = {}) {
  const ant = seg(t, start - anticipation, start) * (1 - seg(t, start, start + 0.06))
  return squash * ant - stretch * bump(t, start, release) + settle * bump(t, start + release, release)
}

// 有分量的落体：t0 起落，t1 接触，height 为起落高度。返回 { y, squash, contact, follower }。
export function drop(t, t0, t1, height) {
  if (t < t0)
    return { y: -height, squash: 0, contact: false, follower: 0 }
  if (t < t1) {
    const u = (t - t0) / (t1 - t0)
    return { y: -height * (1 - u * u), squash: -0.05 * u * u, contact: false, follower: 0 }
  }
  const dt = t - t1
  let squash = 0
  if (dt < 0.05)
    squash = 0.09 * (dt / 0.05)
  else if (dt < 0.15)
    squash = 0.09 + (-0.025 - 0.09) * ((dt - 0.05) / 0.10)
  else if (dt < 0.32)
    squash = -0.025 * (1 - (dt - 0.15) / 0.17)
  const lag = dt - LAG.near
  const follower = lag > 0 && lag < 0.34 ? Math.sin((Math.PI * lag) / 0.17) * Math.exp(-lag / 0.16) : 0
  return { y: 0, squash, contact: true, follower }
}

// 找出时间表里没有任何动作在进行的空档。
export function findGaps(windows, { minGap = 0.5, from = null, to = null } = {}) {
  const sorted = [...windows].sort((a, b) => a.start - b.start)
  const gaps = []
  let cursor = from ?? (sorted[0]?.start ?? 0)
  for (const w of sorted) {
    if (w.start - cursor >= minGap)
      gaps.push({ start: cursor, end: w.start, duration: w.start - cursor })
    cursor = Math.max(cursor, w.end)
  }
  if (to != null && to - cursor >= minGap)
    gaps.push({ start: cursor, end: to, duration: to - cursor })
  return gaps
}

// 动作链：按配音词点排相邻动作，识别超过 minGap 的空档。
export function chain(beats, { overlap = 0.12, lead = 0.1, minGap = 0.5 } = {}) {
  const windows = []
  for (const b of beats) {
    const start = b.at - lead
    const prev = windows[windows.length - 1]
    if (prev && start - prev.end > -overlap && start - prev.end < minGap)
      prev.end = start + overlap
    windows.push({ id: b.id, start, end: start + b.dur })
  }
  return { windows, gaps: findGaps(windows, { minGap }) }
}

// 按镜头职责曲线从 start 走到 end。
export const cameraTiming = (start, end, e = ease.camera) => t => e(window01(t, start, end))
