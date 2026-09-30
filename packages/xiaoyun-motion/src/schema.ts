import { z } from 'zod'
import { EASINGS, MOTION_VERSION } from './constants'

const second = z.number().finite().min(0).max(120)
const duration = z.number().finite().min(0.001).max(30)
const easing = z.enum(EASINGS)
const pose = z.strictObject({
  at: second,
  duration,
  rotation: z.number().finite().min(-15).max(15),
  x: z.number().finite().min(-100).max(100),
  y: z.number().finite().min(-100).max(100),
  scaleX: z.number().finite().min(0.9).max(1.1),
  scaleY: z.number().finite().min(0.9).max(1.1),
})
const hairStop = z.strictObject({ at: second, duration, scale: z.number().finite().min(-50).max(50) })
const mouthStop = z.strictObject({ at: second, duration, scaleX: z.number().finite().min(0.4).max(1.2), scaleY: z.number().finite().min(0.05).max(1.2) })
const window = z.strictObject({ start: second, end: second })

export const motionSchema = z.strictObject({
  version: z.literal(MOTION_VERSION),
  asset: z.strictObject({ id: z.literal('xiaoyun-flat-v2'), sha256: z.string().regex(/^[a-f0-9]{64}$/u) }),
  name: z.string().trim().min(1).max(100),
  intent: z.string().trim().max(1000),
  duration: z.number().finite().min(0.5).max(120),
  speed: z.number().finite().min(0.25).max(2),
  sway: z.strictObject({ enabled: z.boolean(), intensity: z.number().finite().min(0).max(1.5), ease: easing, poses: z.array(pose).max(100) }),
  hair: z.strictObject({ enabled: z.boolean(), intensity: z.number().finite().min(0).max(1.5), ease: easing, stops: z.array(hairStop).max(300) }),
  blink: z.strictObject({
    enabled: z.boolean(),
    times: z.array(second).max(100),
    close: duration,
    hold: second,
    open: duration,
    rightDelay: z.number().finite().min(0).max(0.04),
    closeEase: easing,
    openEase: easing,
  }),
  mouth: z.strictObject({ enabled: z.boolean(), ease: easing, windows: z.array(window).max(100), stops: z.array(mouthStop).max(500), closed: z.array(window).max(100), audioAlignment: z.literal(false) }),
}).superRefine((motion, context) => {
  const issue = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message })
  function track(items: { at: number, duration: number }[], path: string[], extra = 0) {
    let end = 0
    items.forEach((item, index) => {
      if (item.at < end - 0.00001)
        issue([...path, index, 'at'], 'Keyframes must be sorted and cannot overlap')
      end = item.at + item.duration
      if (end + extra > motion.duration)
        issue([...path, index], 'Motion extends beyond the composition duration')
    })
  }
  track(motion.sway.poses, ['sway', 'poses'])
  track(motion.hair.stops, ['hair', 'stops'], 0.12)
  track(motion.mouth.stops, ['mouth', 'stops'])
  const blinkLength = motion.blink.close + motion.blink.hold + motion.blink.open + motion.blink.rightDelay + 0.01
  track(motion.blink.times.map(at => ({ at, duration: blinkLength })), ['blink', 'times'])
  function windows(items: { start: number, end: number }[], path: string[]) {
    let end = 0
    items.forEach((item, index) => {
      if (item.start < end || item.end <= item.start || item.end > motion.duration)
        issue([...path, index], 'Windows must be sorted, non-overlapping and inside the composition')
      end = item.end
    })
  }
  windows(motion.mouth.windows, ['mouth', 'windows'])
  windows(motion.mouth.closed, ['mouth', 'closed'])
  motion.mouth.stops.forEach((stop, index) => {
    if (!motion.mouth.windows.some(window => stop.at >= window.start && stop.at + stop.duration <= window.end))
      issue(['mouth', 'stops', index], 'Mouth keyframe must fit inside a speaking window')
  })
  motion.mouth.closed.forEach((closed, index) => {
    if (closed.end - closed.start < 0.025 || (index > 0 && closed.start < motion.mouth.closed[index - 1].end + 0.03))
      issue(['mouth', 'closed', index], 'Closed mouth transitions cannot overlap')
    if (!motion.mouth.windows.some(window => closed.start >= window.start && closed.end + 0.03 <= window.end))
      issue(['mouth', 'closed', index], 'Closed mouth must fit inside a speaking window')
  })
})

export function parseMotion(input: unknown) {
  return motionSchema.parse(input)
}
