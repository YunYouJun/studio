import type { gsap } from 'gsap'
import type { XiaoyunMotion } from '../src/types'

export type MotionFeature = 'blink' | 'mouth' | 'hair'
export interface MotionTuning {
  intensity?: number
  speed?: number
  ease?: XiaoyunMotion['sway']['ease']
}

export interface PreviewStageHandle {
  seek: (position: number) => void
  zoom: (closeup: boolean) => void
}

export interface CompositionWindow extends Window {
  __timelines?: Record<string, gsap.core.Timeline>
}
