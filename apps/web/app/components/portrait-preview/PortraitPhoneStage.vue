<script setup lang="ts">
import type {
  PortraitDeviceId,
  PortraitDevicePreset,
  PortraitMediaItem,
  PortraitPlatformMode,
  PortraitPointVerdict,
  PortraitStressOptions,
} from '#shared/portrait-preview'
import { Clapperboard } from '@lucide/vue'
import { computed, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import {
  classifyPortraitPoint,
  PORTRAIT_CANVAS,
  PORTRAIT_DEVICE_PRESETS,
  PORTRAIT_SAFE_ZONES,
} from '#shared/portrait-preview'
import DouyinChromeOverlay from './DouyinChromeOverlay.vue'
import PlatformChromeIcon from './PlatformChromeIcons.vue'
import SafeAreaEngineeringOverlay from './SafeAreaEngineeringOverlay.vue'
import XiaohongshuChromeOverlay from './XiaohongshuChromeOverlay.vue'
import XiaohongshuFeedCard from './XiaohongshuFeedCard.vue'

const props = withDefaults(defineProps<{
  media: PortraitMediaItem | null
  mode: PortraitPlatformMode
  device: PortraitDeviceId
  stress: PortraitStressOptions
  compact?: boolean
  muted?: boolean
  playbackRate?: number
  externalTime?: number | null
  playing?: boolean
}>(), {
  compact: false,
  muted: true,
  playbackRate: 1,
  externalTime: null,
  playing: false,
})

const emit = defineEmits<{
  hoverPoint: [verdict: PortraitPointVerdict | null]
  timeupdate: [currentTime: number, duration: number]
  loadedmetadata: [meta: { width: number, height: number, duration: number }]
  playStateChange: [playing: boolean]
}>()

const FPS = 30
/** Drift tolerated before an external clock forces a seek (seconds). */
const PLAYING_DRIFT = 0.25
const PAUSED_DRIFT = 0.002

const FALLBACK_PRESET: PortraitDevicePreset = {
  aspectHeight: 16,
  aspectWidth: 9,
  cropPerSidePct: 0,
  hasDynamicIsland: false,
  id: 'standard-9-16',
  label: '标准 9:16 母版',
  ratioLabel: '9:16',
}

const preset = computed<PortraitDevicePreset>(() => PORTRAIT_DEVICE_PRESETS.find(item => item.id === props.device) ?? FALLBACK_PRESET)

/**
 * Fraction of the screen height used by the video viewport. The platform fills the screen width
 * with the 9:16 frame cropped by `cropPerSidePct` on each side; whatever height remains below it is
 * the opaque platform footer (Douyin tab bar / owner bar, Xiaohongshu comment bar).
 */
const viewportRatio = computed(() => {
  const { aspectHeight, aspectWidth, cropPerSidePct } = preset.value
  const visibleWidth = 1 - 2 * cropPerSidePct / 100
  const ratio = (PORTRAIT_CANVAS.height / PORTRAIT_CANVAS.width) / visibleWidth * (aspectWidth / aspectHeight)
  return Math.min(1, Math.max(0.5, ratio))
})

const screenStyle = computed(() => ({
  '--vp': viewportRatio.value.toFixed(5),
  'aspectRatio': `${preset.value.aspectWidth} / ${preset.value.aspectHeight}`,
}))

const isFeed = computed(() => props.mode === 'xhs-feed')
const isDouyin = computed(() => props.mode === 'douyin-viewer' || props.mode === 'douyin-owner')
const statusTone = computed(() => isFeed.value ? 'dark' : 'light')
const islandActivity = computed(() => preset.value.hasDynamicIsland && props.mode === 'douyin-owner')
const statusStyle = computed(() => props.device === 'iphone-195-9' ? 'ios' : 'android')

// ---------------------------------------------------------------------------
// Media + playback
// ---------------------------------------------------------------------------
const video = useTemplateRef<HTMLVideoElement>('video')
const isPlaying = shallowRef(false)
const currentTime = shallowRef(0)
const duration = shallowRef(0)
const hover = shallowRef<PortraitPointVerdict | null>(null)
const progress = computed(() => duration.value > 0 ? currentTime.value / duration.value : 0)
let lastKnownTime = 0
let frameHandle = 0

function stopTicker(): void {
  if (frameHandle && typeof cancelAnimationFrame === 'function')
    cancelAnimationFrame(frameHandle)
  frameHandle = 0
}

function publishTime(element: HTMLVideoElement): void {
  const time = element.currentTime || 0
  lastKnownTime = time
  currentTime.value = time
  emit('timeupdate', time, duration.value)
}

function tick(): void {
  const element = video.value
  // A freshly remounted <video> reports 0 until metadata arrives; never let it clobber the clock.
  if (element && element.readyState >= 1)
    publishTime(element)
  frameHandle = isPlaying.value ? requestAnimationFrame(tick) : 0
}

function setPlaying(next: boolean): void {
  if (isPlaying.value === next)
    return
  isPlaying.value = next
  emit('playStateChange', next)
  stopTicker()
  if (next && typeof requestAnimationFrame === 'function')
    frameHandle = requestAnimationFrame(tick)
}

function safePlay(element: HTMLVideoElement): void {
  element.play().catch(() => {
    // Autoplay with sound can be rejected by the browser; surface the paused state.
    setPlaying(false)
  })
}

function onLoadedMetadata(event: Event): void {
  const element = event.target as HTMLVideoElement
  duration.value = Number.isFinite(element.duration) ? element.duration : 0
  element.muted = props.muted
  element.playbackRate = props.playbackRate
  // Same instance remounting the <video> (stage <-> feed card) resumes from its own last frame;
  // a fresh instance (e.g. a 4-up compare card) joins the shared external clock.
  const resumeAt = lastKnownTime > 0 ? lastKnownTime : (props.externalTime ?? 0)
  if (resumeAt > 0 && resumeAt < duration.value)
    element.currentTime = resumeAt
  emit('loadedmetadata', { width: element.videoWidth, height: element.videoHeight, duration: duration.value })
  publishTime(element)
  if (props.playing || isPlaying.value)
    safePlay(element)
}

function onImageLoad(event: Event): void {
  const element = event.target as HTMLImageElement
  duration.value = 0
  currentTime.value = 0
  emit('loadedmetadata', { width: element.naturalWidth, height: element.naturalHeight, duration: 0 })
}

function onPlay(): void {
  setPlaying(true)
}

function onPause(event: Event): void {
  // Moving the <video> between the stage and the 3:4 feed card detaches it; that implicit pause
  // must not leak to the workbench as a user pause.
  if (!(event.target as HTMLVideoElement).isConnected)
    return
  setPlaying(false)
}

function onTimeEvent(event: Event): void {
  const element = event.target as HTMLVideoElement
  if (!isPlaying.value)
    publishTime(element)
}

function seekTo(time: number): void {
  const element = video.value
  if (!element || !Number.isFinite(time))
    return
  const max = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : Math.max(0, time)
  const target = Math.min(max, Math.max(0, time))
  element.currentTime = target
  lastKnownTime = target
  currentTime.value = target
  emit('timeupdate', target, duration.value)
}

function stepFrames(delta: number): void {
  const element = video.value
  if (!element)
    return
  if (!element.paused)
    element.pause()
  const frame = Math.round(element.currentTime * FPS) + Math.trunc(delta)
  seekTo(frame / FPS)
}

function togglePlay(): void {
  const element = video.value
  if (!element)
    return
  if (element.paused || element.ended)
    safePlay(element)
  else
    element.pause()
}

function getVideoElement(): HTMLVideoElement | null {
  return video.value ?? null
}

watch(() => props.playing, (next) => {
  const element = video.value
  if (!element)
    return
  if (next && element.paused)
    safePlay(element)
  else if (!next && !element.paused)
    element.pause()
})

watch(() => props.muted, (next) => {
  if (video.value)
    video.value.muted = next
})

watch(() => props.playbackRate, (next) => {
  if (video.value && Number.isFinite(next) && next > 0)
    video.value.playbackRate = next
})

watch(() => props.externalTime, (time) => {
  const element = video.value
  if (time == null || !element || element.readyState < 1)
    return
  const drift = Math.abs(element.currentTime - time)
  if (drift > (element.paused ? PAUSED_DRIFT : PLAYING_DRIFT)) {
    element.currentTime = time
    lastKnownTime = time
    currentTime.value = time
  }
})

watch(() => props.media?.url, () => {
  lastKnownTime = 0
  currentTime.value = 0
  duration.value = 0
  setPlaying(false)
})

watch(() => props.mode, () => {
  if (hover.value) {
    hover.value = null
    emit('hoverPoint', null)
  }
})

onBeforeUnmount(stopTicker)

// ---------------------------------------------------------------------------
// Coordinate probe (logical 1080x1920 frame)
// ---------------------------------------------------------------------------
function onPointerMove(event: PointerEvent, surface: 'stage' | 'feed'): void {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0)
    return
  const rx = (event.clientX - rect.left) / rect.width
  const ry = (event.clientY - rect.top) / rect.height
  const frame = surface === 'feed'
    ? PORTRAIT_SAFE_ZONES.xhsFeed3x4Crop
    : { x: 0, y: 0, width: PORTRAIT_CANVAS.width, height: PORTRAIT_CANVAS.height }
  const verdict = classifyPortraitPoint(
    Math.round(frame.x + rx * frame.width),
    Math.round(frame.y + ry * frame.height),
  )
  hover.value = verdict
  emit('hoverPoint', verdict)
}

function clearHover(): void {
  hover.value = null
  emit('hoverPoint', null)
}

defineExpose({ seekTo, stepFrames, togglePlay, getVideoElement })
</script>

<template>
  <div
    class="portrait-phone"
    :class="[`device-${device}`, `mode-${mode}`, { 'is-compact': compact }]"
  >
    <div class="phone-shell">
      <span class="phone-key phone-key--action" aria-hidden="true" />
      <span class="phone-key phone-key--volume-up" aria-hidden="true" />
      <span class="phone-key phone-key--volume-down" aria-hidden="true" />
      <span class="phone-key phone-key--power" aria-hidden="true" />

      <div class="phone-bezel">
        <div class="phone-screen" :style="screenStyle">
          <XiaohongshuFeedCard v-if="isFeed" :stress="stress">
            <template #media>
              <div class="feed-media" @pointermove="onPointerMove($event, 'feed')" @pointerleave="clearHover">
                <video
                  v-if="media?.kind === 'video'"
                  ref="video"
                  class="phone-media"
                  :src="media.url"
                  :muted="muted"
                  playsinline
                  preload="auto"
                  disablepictureinpicture
                  disableremoteplayback
                  @loadedmetadata="onLoadedMetadata"
                  @play="onPlay"
                  @pause="onPause"
                  @ended="setPlaying(false)"
                  @timeupdate="onTimeEvent"
                  @seeked="onTimeEvent"
                />
                <img
                  v-else-if="media?.kind === 'image'"
                  class="phone-media"
                  :src="media.url"
                  :alt="media.label"
                  draggable="false"
                  @load="onImageLoad"
                >
                <div v-else class="media-empty media-empty--feed">
                  <Clapperboard class="media-empty-icon" aria-hidden="true" />
                </div>
                <SafeAreaEngineeringOverlay
                  v-if="stress.safeOverlay"
                  :hover="hover"
                  :viewport="PORTRAIT_SAFE_ZONES.xhsFeed3x4Crop"
                  compact
                />
              </div>
            </template>
          </XiaohongshuFeedCard>

          <template v-else>
            <div class="phone-viewport">
              <div class="phone-stage" @pointermove="onPointerMove($event, 'stage')" @pointerleave="clearHover">
                <video
                  v-if="media?.kind === 'video'"
                  ref="video"
                  class="phone-media"
                  :src="media.url"
                  :muted="muted"
                  playsinline
                  preload="auto"
                  disablepictureinpicture
                  disableremoteplayback
                  @loadedmetadata="onLoadedMetadata"
                  @play="onPlay"
                  @pause="onPause"
                  @ended="setPlaying(false)"
                  @timeupdate="onTimeEvent"
                  @seeked="onTimeEvent"
                />
                <img
                  v-else-if="media?.kind === 'image'"
                  class="phone-media"
                  :src="media.url"
                  :alt="media.label"
                  draggable="false"
                  @load="onImageLoad"
                >
                <div v-else class="media-empty">
                  <Clapperboard class="media-empty-icon" aria-hidden="true" />
                  <strong>等待 9:16 媒体</strong>
                  <span>拖入渲染成片或 QA 截图，或从 .studio 列表选择</span>
                </div>
                <SafeAreaEngineeringOverlay v-if="stress.safeOverlay" :hover="hover" :compact="compact" />
              </div>
            </div>

            <DouyinChromeOverlay
              v-if="isDouyin"
              :variant="mode === 'douyin-owner' ? 'owner' : 'viewer'"
              :stress="stress"
              :playing="isPlaying"
              :progress="progress"
              :compact="compact"
            />
            <XiaohongshuChromeOverlay v-else :stress="stress" :progress="progress" />
          </template>

          <!-- System status bar -->
          <div class="phone-status" :class="[`is-${statusTone}`, `is-${statusStyle}`]" aria-hidden="true">
            <div class="status-side status-side--left">
              <span class="status-time">21:43</span>
            </div>
            <div
              v-if="preset.hasDynamicIsland"
              class="dynamic-island"
              :class="{ 'is-expanded': islandActivity }"
            >
              <template v-if="islandActivity">
                <span class="island-activity">
                  <span class="island-app"><PlatformChromeIcon name="car" /></span>
                  <span>2分接驾</span>
                </span>
                <span class="island-plate">粤ABU8644</span>
              </template>
              <span v-else class="island-lens" />
            </div>
            <span v-else-if="device === 'android-20-9'" class="punch-hole" />
            <span v-else class="status-notchless" />
            <div class="status-side status-side--right">
              <PlatformChromeIcon v-if="!islandActivity" name="cellular" class="status-cellular" />
              <span v-if="statusStyle === 'ios' && !islandActivity" class="status-network">5G</span>
              <PlatformChromeIcon v-if="statusStyle === 'android'" name="wifi" class="status-wifi" />
              <PlatformChromeIcon name="battery" :level="61" class="status-battery" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.portrait-phone {
  --phone-radius: 12.6cqw;
  --phone-bezel: 2.3cqw;
  --phone-rim: 1.05cqw;

  position: relative;
  width: 100%;
  container-type: inline-size;
}

.device-android-20-9 {
  --phone-radius: 8.4cqw;
  --phone-bezel: 1.9cqw;
  --phone-rim: 0.9cqw;
}

.device-standard-9-16 {
  --phone-radius: 5.6cqw;
  --phone-bezel: 2.8cqw;
  --phone-rim: 0.9cqw;
}

.portrait-phone.is-compact {
  --phone-bezel: 1.7cqw;
  --phone-rim: 0.8cqw;
}

/* Titanium rim */
.phone-shell {
  position: relative;
  padding: var(--phone-rim);
  border-radius: calc(var(--phone-radius) + var(--phone-bezel) + var(--phone-rim));
  background:
    linear-gradient(150deg, #a3a7ae 0%, #5d6168 18%, #8d9198 38%, #3f4248 62%, #74787f 82%, #b4b8bf 100%);
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 0.28),
    inset 0 0 0 1px rgb(255 255 255 / 0.28),
    0 2.4cqw 6cqw -1.6cqw rgb(0 0 0 / 0.45),
    0 9cqw 16cqw -8cqw rgb(0 0 0 / 0.38);
}

.device-android-20-9 .phone-shell {
  background: linear-gradient(150deg, #4b4f57 0%, #23252a 30%, #3a3d44 60%, #17181b 100%);
}

.device-standard-9-16 .phone-shell {
  background: linear-gradient(150deg, #3d4048 0%, #1d1f23 45%, #2e3036 100%);
}

.phone-key {
  position: absolute;
  width: 0.9cqw;
  border-radius: 0.6cqw;
  background: linear-gradient(90deg, #4a4d53, #8e9299 55%, #5a5d63);
}

.phone-key--action {
  top: 17%;
  left: -0.75cqw;
  height: 5%;
}

.phone-key--volume-up {
  top: 25%;
  left: -0.75cqw;
  height: 8%;
}

.phone-key--volume-down {
  top: 35%;
  left: -0.75cqw;
  height: 8%;
}

.phone-key--power {
  top: 28%;
  right: -0.75cqw;
  height: 12%;
}

.device-android-20-9 .phone-key--action,
.device-standard-9-16 .phone-key--action {
  display: none;
}

/* Obsidian bezel */
.phone-bezel {
  padding: var(--phone-bezel);
  border-radius: calc(var(--phone-radius) + var(--phone-bezel));
  background: #050507;
  box-shadow: inset 0 0 0 0.35cqw rgb(255 255 255 / 0.05);
}

.phone-screen {
  --u: calc(100cqh * var(--vp) / 1920);
  --footer-h: max(calc(100cqh * (1 - var(--vp))), calc(var(--u) * 168));

  position: relative;
  width: 100%;
  overflow: hidden;
  border-radius: var(--phone-radius);
  background: #000;
  container-type: size;
  isolation: isolate;
  transform: translateZ(0);
}

/* Video viewport (screen width x cropped 9:16 height) and the full 9:16 stage inside it */
.phone-viewport {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: calc(var(--vp) * 100%);
  overflow: hidden;
  background: #000;
}

.phone-stage {
  position: absolute;
  top: 0;
  left: 50%;
  height: 100%;
  aspect-ratio: 9 / 16;
  overflow: hidden;
  cursor: crosshair;
  transform: translateX(-50%);
}

.feed-media {
  position: absolute;
  inset: 0;
  cursor: crosshair;
}

.phone-media {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 50%;
  pointer-events: none;
  user-select: none;
}

.media-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: calc(var(--u) * 18);
  padding: 0 calc(var(--u) * 200);
  background:
    radial-gradient(circle at 50% 38%, rgb(56 189 248 / 0.18), transparent 55%),
    linear-gradient(180deg, #0f172a 0%, #172036 55%, #0b1120 100%);
  color: rgb(226 232 240 / 0.78);
  font-size: calc(var(--u) * 30);
  line-height: 1.5;
  text-align: center;
}

.media-empty strong {
  color: #f8fafc;
  font-size: calc(var(--u) * 38);
}

.media-empty-icon {
  width: calc(var(--u) * 96);
  height: calc(var(--u) * 96);
  color: rgb(125 211 252 / 0.9);
  stroke-width: 1.5;
}

.media-empty--feed {
  padding: 0;
}

/* Status bar */
.phone-status {
  position: absolute;
  top: calc(var(--u) * 28);
  right: 0;
  left: 0;
  z-index: 6;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: calc(var(--u) * 92);
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', sans-serif;
  pointer-events: none;
}

.phone-status.is-dark {
  --battery-ink: #fff;

  color: #111;
}

.phone-status.is-light .status-side {
  filter: drop-shadow(0 calc(var(--u) * 1) calc(var(--u) * 3) rgb(0 0 0 / 0.3));
}

.phone-status.is-android {
  top: calc(var(--u) * 16);
  height: calc(var(--u) * 64);
}

.status-side {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 10);
  min-width: 0;
}

.status-side--left {
  justify-content: center;
}

.status-side--right {
  justify-content: center;
}

.is-android .status-side--left {
  justify-content: flex-start;
  padding-left: calc(var(--u) * 52);
}

.is-android .status-side--right {
  justify-content: flex-end;
  padding-right: calc(var(--u) * 48);
}

.status-time {
  font-size: calc(var(--u) * 38);
  font-weight: 600;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}

.is-android .status-time {
  font-size: calc(var(--u) * 31);
  font-weight: 500;
}

.status-cellular {
  width: calc(var(--u) * 40);
  height: calc(var(--u) * 27);
}

.status-network {
  font-size: calc(var(--u) * 30);
  font-weight: 700;
  letter-spacing: -0.02em;
}

.status-wifi {
  width: calc(var(--u) * 36);
  height: calc(var(--u) * 26);
}

.status-battery {
  width: calc(var(--u) * 62);
  height: calc(var(--u) * 29);
}

.is-android .status-cellular {
  width: calc(var(--u) * 32);
  height: calc(var(--u) * 22);
}

.is-android .status-battery {
  width: calc(var(--u) * 54);
  height: calc(var(--u) * 25);
}

.dynamic-island {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 32cqw;
  height: 100%;
  padding: 0 calc(var(--u) * 26);
  border-radius: 999px;
  background: #000;
  color: #fff;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.04);
  transition: width 320ms cubic-bezier(0.32, 0.72, 0, 1);
}

.dynamic-island.is-expanded {
  width: 65cqw;
}

.island-lens {
  position: absolute;
  top: 50%;
  right: calc(var(--u) * 24);
  width: calc(var(--u) * 32);
  height: calc(var(--u) * 32);
  border-radius: 50%;
  background:
    radial-gradient(circle at 36% 34%, rgb(120 140 190 / 0.55) 0 8%, transparent 14%),
    radial-gradient(circle at 50% 50%, #1b2233 0 34%, #0a0d16 46%, #05060a 62%, #11131a 72%, #030304 100%);
  box-shadow: 0 0 0 calc(var(--u) * 2) rgb(40 48 70 / 0.55);
  transform: translateY(-50%);
}

.island-activity {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 14);
  font-size: calc(var(--u) * 30);
  font-weight: 600;
}

.island-app {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 44);
  height: calc(var(--u) * 44);
  border-radius: calc(var(--u) * 12);
  background: #2563eb;
  font-size: calc(var(--u) * 32);
}

.island-plate {
  font-size: calc(var(--u) * 30);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.punch-hole {
  width: calc(var(--u) * 36);
  height: calc(var(--u) * 36);
  border-radius: 50%;
  background: radial-gradient(circle at 40% 38%, #2a3246 0 18%, #07080c 40%, #000 100%);
  box-shadow: 0 0 0 calc(var(--u) * 3) rgb(20 20 24 / 0.9);
}

.status-notchless {
  width: 0;
}

@media (prefers-reduced-motion: reduce) {
  .dynamic-island {
    transition: none;
  }
}
</style>
