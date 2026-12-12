<script setup lang="ts">
import type { PortraitPointVerdict, PortraitRect } from '#shared/portrait-preview'
import { computed } from 'vue'
import { PORTRAIT_CANVAS, PORTRAIT_DEVICE_PRESETS, PORTRAIT_SAFE_ZONES } from '#shared/portrait-preview'

/**
 * Engineering overlay drawn in the 1080x1920 logical coordinate space of the video frame.
 * It must be mounted inside the element that holds the `object-fit: cover` media at the same
 * box size (the 9:16 stage, or the 3:4 feed crop with `viewport = xhsFeed3x4Crop`) so every
 * line stays pixel-locked to the underlying frame no matter how the device crops the sides.
 */
const props = withDefaults(defineProps<{
  hover?: PortraitPointVerdict | null
  /** Visible window of the logical canvas, e.g. the 3:4 feed crop. Defaults to the full frame. */
  viewport?: PortraitRect
  compact?: boolean
}>(), {
  hover: null,
  viewport: () => ({ x: 0, y: 0, width: PORTRAIT_CANVAS.width, height: PORTRAIT_CANVAS.height }),
  compact: false,
})

const W = PORTRAIT_CANVAS.width
const H = PORTRAIT_CANVAS.height
const Z = PORTRAIT_SAFE_ZONES

const viewBox = computed(() => `${props.viewport.x} ${props.viewport.y} ${props.viewport.width} ${props.viewport.height}`)
/** Keep strokes and labels legible when the visible window is smaller than the full frame. */
const scale = computed(() => props.viewport.width / W)
const labelSize = computed(() => (props.compact ? 34 : 27) * scale.value)
const stroke = computed(() => 4 * scale.value)
const dash = computed(() => `${18 * scale.value} ${12 * scale.value}`)

const cropGuides = computed(() => PORTRAIT_DEVICE_PRESETS
  .filter(preset => preset.cropPerSidePct > 0)
  .map(preset => ({
    id: preset.id,
    label: preset.ratioLabel,
    inset: Math.round(W * preset.cropPerSidePct / 100),
  })))

const severityColor: Record<PortraitPointVerdict['severity'], string> = {
  caution: '#f59e0b',
  danger: '#f43f5e',
  safe: '#10b981',
}

const hoverLabel = computed(() => {
  const point = props.hover
  if (!point)
    return null
  const flipX = point.x > props.viewport.x + props.viewport.width * 0.58
  const flipY = point.y < props.viewport.y + props.viewport.height * 0.12
  const pad = 22 * scale.value
  return {
    anchor: flipX ? 'end' : 'start',
    color: severityColor[point.severity],
    x: point.x + (flipX ? -pad : pad),
    y: point.y + (flipY ? pad + labelSize.value * 1.6 : -pad),
    text: `${Math.round(point.x)}, ${Math.round(point.y)}`,
    zone: point.label,
  }
})
</script>

<template>
  <svg
    class="safe-overlay"
    :viewBox="viewBox"
    preserveAspectRatio="none"
    aria-hidden="true"
    focusable="false"
    xmlns="http://www.w3.org/2000/svg"
  >
    <!-- Top chrome band: status bar / Dynamic Island / platform top bar -->
    <rect :x="0" :y="0" :width="W" :height="Z.topChrome.height" fill="#f43f5e" fill-opacity=".14" />
    <line :x1="0" :x2="W" :y1="Z.topChrome.height" :y2="Z.topChrome.height" stroke="#f43f5e" :stroke-width="stroke" :stroke-dasharray="dash" />
    <text class="safe-label" :x="W / 2" :y="Z.topChrome.height - 92" :font-size="labelSize" fill="#fecdd3" text-anchor="middle">Top Chrome y≤240</text>

    <!-- Below the caption ceiling: platform caption / AI notice / progress -->
    <rect :x="0" :y="Z.captionCeilingY" :width="W" :height="H - Z.captionCeilingY" fill="#e11d48" fill-opacity=".1" />

    <!-- Left friend-like / danmaku rail (amber) -->
    <rect
      :x="Z.leftFriendRail.x" :y="Z.leftFriendRail.y" :width="Z.leftFriendRail.width" :height="H - Z.leftFriendRail.y"
      fill="#f59e0b" fill-opacity=".16" stroke="#f59e0b" :stroke-width="stroke" :stroke-dasharray="dash"
    />
    <text class="safe-label" :x="66" :y="Z.leftFriendRail.y + labelSize * 1.5" :font-size="labelSize" fill="#fde68a">好友赞/弹</text>
    <text class="safe-label" :x="66" :y="Z.leftFriendRail.y + labelSize * 2.8" :font-size="labelSize" fill="#fde68a">x≤220</text>

    <!-- Right action rail (rose) -->
    <rect
      :x="Z.rightActionRail.x" :y="Z.rightActionRail.y" :width="W - Z.rightActionRail.x" :height="H - Z.rightActionRail.y"
      fill="#fb7185" fill-opacity=".16" stroke="#fb7185" :stroke-width="stroke" :stroke-dasharray="dash"
    />
    <text class="safe-label" :x="1020" :y="Z.rightActionRail.y - labelSize * 0.5" :font-size="labelSize" fill="#fecdd3" text-anchor="end">互动栏 x≥890</text>

    <!-- Device side-crop guides (visible on the 9:16 master, cropped away on taller phones) -->
    <g v-for="guide in cropGuides" :key="guide.id" stroke="#a5b4fc" stroke-opacity=".7" :stroke-width="stroke * .6" :stroke-dasharray="`${6 * scale} ${10 * scale}`">
      <line :x1="guide.inset" :x2="guide.inset" :y1="Z.topChrome.height" :y2="Z.captionCeilingY" />
      <line :x1="W - guide.inset" :x2="W - guide.inset" :y1="Z.topChrome.height" :y2="Z.captionCeilingY" />
    </g>

    <!-- Safe zones -->
    <rect
      :x="Z.upper.x" :y="Z.upper.y" :width="Z.upper.width" :height="Z.upper.height"
      fill="#10b981" fill-opacity=".06" stroke="#10b981" :stroke-width="stroke" :stroke-dasharray="dash"
    />
    <text class="safe-label" :x="Z.upper.x + 14 * scale" :y="Z.upper.y + labelSize * 1.3" :font-size="labelSize" fill="#a7f3d0">Upper Safe 240–820 · 888w</text>

    <rect
      :x="Z.lowerMid.x" :y="Z.lowerMid.y" :width="Z.lowerMid.width" :height="Z.lowerMid.height"
      fill="#0ea5e9" fill-opacity=".06" stroke="#38bdf8" :stroke-width="stroke" :stroke-dasharray="dash"
    />
    <text class="safe-label" :x="Z.lowerMid.x + 14 * scale" :y="Z.lowerMid.y + labelSize * 1.3" :font-size="labelSize" fill="#bae6fd">Lower-Mid 820–1185 · 700w</text>

    <rect
      :x="Z.lowerSafe.x" :y="Z.lowerSafe.y" :width="Z.lowerSafe.width" :height="Z.lowerSafe.height"
      fill="#06b6d4" fill-opacity=".08" stroke="#22d3ee" :stroke-width="stroke" :stroke-dasharray="dash"
    />
    <text class="safe-label" :x="Z.lowerSafe.x + 14 * scale" :y="Z.lowerSafe.y + labelSize * 1.3" :font-size="labelSize" fill="#a5f3fc">Lower-Safe 1185–1330 · 640w</text>

    <!-- Caption ceiling -->
    <line :x1="0" :x2="W" :y1="Z.captionCeilingY" :y2="Z.captionCeilingY" stroke="#dc2626" :stroke-width="stroke * 1.5" :stroke-dasharray="`${26 * scale} ${12 * scale}`" />
    <text class="safe-label" :x="Z.lowerSafe.x + 14 * scale" :y="Z.captionCeilingY + labelSize * 1.35" :font-size="labelSize" fill="#fecaca" font-weight="700">Caption Ceiling y=1330</text>

    <!-- Hover crosshair -->
    <g v-if="hover && hoverLabel" class="safe-crosshair">
      <line :x1="viewport.x" :x2="viewport.x + viewport.width" :y1="hover.y" :y2="hover.y" stroke="#0b0b0d" stroke-opacity=".55" :stroke-width="stroke * 1.6" />
      <line :x1="hover.x" :x2="hover.x" :y1="viewport.y" :y2="viewport.y + viewport.height" stroke="#0b0b0d" stroke-opacity=".55" :stroke-width="stroke * 1.6" />
      <line :x1="viewport.x" :x2="viewport.x + viewport.width" :y1="hover.y" :y2="hover.y" :stroke="hoverLabel.color" :stroke-width="stroke * .6" />
      <line :x1="hover.x" :x2="hover.x" :y1="viewport.y" :y2="viewport.y + viewport.height" :stroke="hoverLabel.color" :stroke-width="stroke * .6" />
      <circle :cx="hover.x" :cy="hover.y" :r="16 * scale" fill="none" stroke="#fff" :stroke-width="stroke" />
      <circle :cx="hover.x" :cy="hover.y" :r="5 * scale" :fill="hoverLabel.color" />
      <text class="safe-label safe-label--hover" :x="hoverLabel.x" :y="hoverLabel.y - labelSize * 1.15" :font-size="labelSize * 1.15" :text-anchor="hoverLabel.anchor" fill="#fff" font-weight="700">{{ hoverLabel.text }}</text>
      <text class="safe-label" :x="hoverLabel.x" :y="hoverLabel.y" :font-size="labelSize" :text-anchor="hoverLabel.anchor" :fill="hoverLabel.color" font-weight="700">{{ hoverLabel.zone }}</text>
    </g>
  </svg>
</template>

<style scoped>
.safe-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  width: 100%;
  height: 100%;
  overflow: hidden;
  pointer-events: none;
  shape-rendering: geometricPrecision;
}

.safe-label {
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-weight: 600;
  letter-spacing: 0.01em;
  paint-order: stroke;
  stroke: rgb(8 10 14 / 0.78);
  stroke-width: 0.22em;
  stroke-linejoin: round;
}

.safe-label--hover {
  font-variant-numeric: tabular-nums;
}
</style>
