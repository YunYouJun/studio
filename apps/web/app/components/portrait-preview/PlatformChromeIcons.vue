<script lang="ts">
import { computed } from 'vue'

/**
 * Zero-emoji vector icon set for the Douyin / Xiaohongshu phone chrome simulation.
 * Every glyph is a hand-tuned SVG path so the simulated UI stays crisp at any phone scale.
 */
export type PlatformChromeIconName
  = | 'battery'
    | 'car'
    | 'cellular'
    | 'chevron-left'
    | 'chevron-right'
    | 'chevron-up'
    | 'creator'
    | 'dy-comment'
    | 'dy-heart'
    | 'dy-more'
    | 'dy-share'
    | 'dy-star'
    | 'friend-1'
    | 'friend-2'
    | 'friend-3'
    | 'friend-4'
    | 'info'
    | 'megaphone'
    | 'menu'
    | 'more-dots'
    | 'music-note'
    | 'pen'
    | 'play'
    | 'plus'
    | 'search'
    | 'wifi'
    | 'xhs-comment'
    | 'xhs-heart'
    | 'xhs-share'
    | 'xhs-star'

const VIEW_BOXES: Partial<Record<PlatformChromeIconName, string>> = {
  'battery': '0 0 28 13',
  'cellular': '0 0 18 12',
  'creator': '0 0 48 48',
  'friend-1': '0 0 48 48',
  'friend-2': '0 0 48 48',
  'friend-3': '0 0 48 48',
  'friend-4': '0 0 48 48',
  'wifi': '0 0 17 12',
}
</script>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  name: PlatformChromeIconName
  /** Filled / liked state for outline icons (Xiaohongshu heart & star). */
  active?: boolean
  /** Battery charge level 0..100 (battery icon only). */
  level?: number
  strokeWidth?: number
}>(), {
  active: false,
  level: 61,
  strokeWidth: 1.6,
})

const viewBox = computed(() => VIEW_BOXES[props.name] ?? '0 0 24 24')
const batteryFill = computed(() => Math.max(0, Math.min(100, props.level)) / 100 * 21)
const STAR_PATH = 'M12 3.4l2.55 5.36 5.86.74-4.3 4.06 1.08 5.83L12 16.56l-5.2 2.83 1.09-5.83-4.3-4.06 5.86-.74z'
</script>

<template>
  <svg
    class="chrome-icon"
    :viewBox="viewBox"
    width="1em"
    height="1em"
    aria-hidden="true"
    focusable="false"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path v-if="name === 'chevron-left'" d="M15.2 4.4 7.6 12l7.6 7.6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
    <path v-else-if="name === 'chevron-right'" d="M9.2 5.2 15.8 12l-6.6 6.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    <path v-else-if="name === 'chevron-up'" d="M5.4 15.2 12 8.6l6.6 6.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    <g v-else-if="name === 'search'" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
      <circle cx="10.8" cy="10.8" r="6.7" />
      <path d="m16 16 4.6 4.6" />
    </g>
    <path v-else-if="name === 'menu'" d="M4 6.5h16M4 12h16M4 17.5h11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    <g v-else-if="name === 'more-dots'" fill="currentColor">
      <circle cx="5" cy="12" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="19" cy="12" r="1.9" />
    </g>
    <path
      v-else-if="name === 'dy-heart'"
      d="M12 20.7c-.32 0-.63-.1-.9-.28C6.3 17.1 2.5 13.66 2.5 9.2c0-2.84 2.24-5.06 5.06-5.06 1.8 0 3.43.9 4.44 2.32 1-1.42 2.63-2.32 4.44-2.32 2.82 0 5.06 2.22 5.06 5.06 0 4.46-3.8 7.9-8.6 11.22-.27.19-.58.28-.9.28z"
      fill="currentColor"
    />
    <path
      v-else-if="name === 'dy-comment'"
      fill="currentColor"
      fill-rule="evenodd"
      d="M12 3.1c5.14 0 9.3 3.64 9.3 8.14s-4.16 8.14-9.3 8.14c-1.13 0-2.22-.18-3.23-.5l-3.74 1.93c-.5.26-1.08-.17-.97-.72l.62-3.16C3.86 15.47 2.7 13.47 2.7 11.24 2.7 6.74 6.86 3.1 12 3.1zM6.68 11.24a1.32 1.32 0 1 0 2.64 0 1.32 1.32 0 1 0-2.64 0zm4 0a1.32 1.32 0 1 0 2.64 0 1.32 1.32 0 1 0-2.64 0zm4 0a1.32 1.32 0 1 0 2.64 0 1.32 1.32 0 1 0-2.64 0z"
    />
    <path v-else-if="name === 'dy-star'" :d="STAR_PATH" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
    <path
      v-else-if="name === 'dy-share'"
      d="M13.3 4.7c0-.62.73-.95 1.2-.54l7 6.2c.37.33.37.9 0 1.22l-7 6.2c-.47.41-1.2.08-1.2-.54v-3.3c-4.62 0-7.78 1.42-10.05 4.72-.29.42-.94.17-.86-.33.92-5.6 4.33-10.12 10.91-10.73z"
      fill="currentColor"
      stroke="currentColor"
      stroke-width=".6"
      stroke-linejoin="round"
    />
    <g v-else-if="name === 'dy-more'" fill="currentColor">
      <circle cx="4.6" cy="12" r="2.2" />
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="19.4" cy="12" r="2.2" />
    </g>
    <path
      v-else-if="name === 'music-note'"
      d="M19.6 3.7v11.5a3 3 0 1 1-1.9-2.8V7.6L10.1 9.1v8.2a3 3 0 1 1-1.9-2.8V5.9c0-.47.33-.87.8-.96l9.7-1.9c.47-.1.9.26.9.66z"
      fill="currentColor"
    />
    <g v-else-if="name === 'megaphone'">
      <path d="M3.6 9.9v4.2c0 .6.45 1.05 1.05 1.05h2.1l5.3 3.9c.36.27.85 0 .85-.43V5.38c0-.44-.5-.7-.85-.43l-5.3 3.9h-2.1c-.6 0-1.05.45-1.05 1.05z" fill="currentColor" />
      <path d="M16.2 8.6a4.6 4.6 0 0 1 0 6.8M18.7 6.2a8 8 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </g>
    <g v-else-if="name === 'info'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11v5.2" />
      <circle cx="12" cy="7.8" r=".4" fill="currentColor" stroke-width="1.6" />
    </g>
    <path
      v-else-if="name === 'xhs-heart'"
      d="M12 20.1C7.15 16.92 3.4 13.66 3.4 9.4c0-2.68 2.1-4.78 4.72-4.78 1.6 0 3 .8 3.88 2.08.88-1.28 2.28-2.08 3.88-2.08 2.62 0 4.72 2.1 4.72 4.78 0 4.26-3.75 7.52-8.6 10.7z"
      :fill="active ? '#ff2442' : 'none'"
      :stroke="active ? '#ff2442' : 'currentColor'"
      :stroke-width="strokeWidth"
      stroke-linejoin="round"
    />
    <path v-else-if="name === 'xhs-star'" :d="STAR_PATH" :fill="active ? '#ffb800' : 'none'" :stroke="active ? '#ffb800' : 'currentColor'" :stroke-width="strokeWidth" stroke-linejoin="round" />
    <path
      v-else-if="name === 'xhs-comment'"
      d="M12 4.3c4.68 0 8.4 3.27 8.4 7.35S16.68 19 12 19c-1.02 0-2-.15-2.9-.43L5.1 20.3l.93-3.42C4.5 15.56 3.6 13.7 3.6 11.65 3.6 7.57 7.32 4.3 12 4.3z"
      fill="none"
      stroke="currentColor"
      :stroke-width="strokeWidth"
      stroke-linejoin="round"
    />
    <path
      v-else-if="name === 'xhs-share'"
      d="M13.6 5.3 20.1 11.4l-6.5 6.1v-3.6c-4.38 0-7.3 1.2-9.5 4.2.8-4.9 3.7-8.6 9.5-9.2z"
      fill="none"
      stroke="currentColor"
      :stroke-width="strokeWidth"
      stroke-linejoin="round"
    />
    <g v-else-if="name === 'pen'" fill="none" stroke="currentColor" :stroke-width="strokeWidth" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4.6 19.4l1-4.1L15.9 5a1.8 1.8 0 0 1 2.55 0l.55.55a1.8 1.8 0 0 1 0 2.55L8.7 18.4z" />
      <path d="m14 6.9 3.1 3.1" />
    </g>
    <path v-else-if="name === 'play'" d="M8 5.7v12.6c0 .74.82 1.18 1.44.78l9.8-6.3c.57-.37.57-1.2 0-1.56l-9.8-6.3C8.82 4.52 8 4.96 8 5.7z" fill="currentColor" />
    <path v-else-if="name === 'plus'" d="M12 5.2v13.6M5.2 12h13.6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" />
    <g v-else-if="name === 'car'" fill="currentColor">
      <path d="M6.6 6.2h10.8c.5 0 .94.3 1.12.77L20.2 11.3c.2.15.3.38.3.62V17a1 1 0 0 1-1 1h-1.6a1 1 0 0 1-1-1v-.9H7.1v.9a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1v-5.08c0-.24.1-.47.3-.62L5.48 6.97c.18-.47.62-.77 1.12-.77z" />
      <path d="M7.3 8.1h9.4l1 2.7H6.3z" fill="#0b1220" opacity=".55" />
    </g>
    <g v-else-if="name === 'cellular'" fill="currentColor">
      <rect x="0" y="8.2" width="3.1" height="3.8" rx=".8" />
      <rect x="4.95" y="5.6" width="3.1" height="6.4" rx=".8" />
      <rect x="9.9" y="3" width="3.1" height="9" rx=".8" />
      <rect x="14.85" y="0" width="3.1" height="12" rx=".8" />
    </g>
    <g v-else-if="name === 'wifi'" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
      <path d="M1.3 4.3a10.4 10.4 0 0 1 14.4 0" />
      <path d="M3.9 7a6.6 6.6 0 0 1 9.2 0" />
      <path d="M6.5 9.65a2.9 2.9 0 0 1 4 0" />
      <circle cx="8.5" cy="11.2" r=".45" fill="currentColor" />
    </g>
    <g v-else-if="name === 'battery'">
      <rect x=".6" y=".6" width="24.2" height="11.8" rx="3.6" fill="currentColor" fill-opacity=".38" />
      <rect x="2.2" y="2.2" :width="batteryFill" height="8.6" rx="2.2" fill="currentColor" />
      <path d="M26.2 4.4c.8.3 1.3 1.1 1.3 2.1s-.5 1.8-1.3 2.1z" fill="currentColor" fill-opacity=".45" />
      <text x="12.7" y="9.6" text-anchor="middle" font-size="8.6" font-weight="700" :style="{ fill: 'var(--battery-ink, #0b0b0d)' }" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif">{{ Math.round(level) }}</text>
    </g>
    <g v-else-if="name === 'creator'">
      <rect width="48" height="48" fill="#dbeafe" />
      <path d="M24 46c-8 0-14-2-17-4l3-9h28l3 9c-3 2-9 4-17 4z" fill="#eff6ff" />
      <path d="M17.5 37.5 24 41l6.5-3.5L24 44z" fill="#3b82f6" />
      <circle cx="12.6" cy="11.4" r="4.6" fill="#f8fafc" stroke="#cbd5e1" stroke-width=".7" />
      <circle cx="35.4" cy="11.4" r="4.6" fill="#f8fafc" stroke="#cbd5e1" stroke-width=".7" />
      <path d="M7.4 33C5.6 21.4 12 11.2 24 11.2S42.4 21.4 40.6 33c-.5 3.2-1.6 5.6-3 7.2-1-4.6-3-7.8-4.6-9.4H15c-1.6 1.6-3.6 4.8-4.6 9.4-1.4-1.6-2.5-4-3-7.2z" fill="#f8fafc" stroke="#cbd5e1" stroke-width=".7" />
      <ellipse cx="24" cy="27.4" rx="9.4" ry="8.8" fill="#fde8dc" />
      <path d="M14 25.2c2.2-6.6 5.8-9.4 10-9.4s7.8 2.8 10 9.4c-2.6-1.4-5-3.2-6.6-5.6-1.2 2.8-4.8 4.6-8.4 4.6-2.2 0-3.8.2-5 1z" fill="#ffffff" stroke="#dbe3ee" stroke-width=".5" />
      <ellipse cx="20.2" cy="28.6" rx="1.7" ry="2.3" fill="#2563eb" />
      <ellipse cx="27.8" cy="28.6" rx="1.7" ry="2.3" fill="#2563eb" />
      <circle cx="20.7" cy="27.8" r=".55" fill="#fff" />
      <circle cx="28.3" cy="27.8" r=".55" fill="#fff" />
      <path d="M22.6 32.6c.8.6 2 .6 2.8 0" fill="none" stroke="#e08a7a" stroke-width=".8" stroke-linecap="round" />
    </g>
    <g v-else-if="name === 'friend-1'">
      <rect width="48" height="48" fill="#d4d4d8" />
      <path d="M8 48c1-9 7.4-14 16-14s15 5 16 14z" fill="#27272a" />
      <circle cx="24" cy="23" r="8.6" fill="#a1866f" />
      <path d="M13.6 21.2c.4-6.4 4.8-10 10.4-10s10 3.6 10.4 10c-3.2-1.4-6.8-2-10.4-2s-7.2.6-10.4 2z" fill="#18181b" />
      <path d="M12 21.4h24.4c.6 0 .8.8.3 1.1-1 .5-2.6.7-4.3.5H16c-1.7.2-3.3 0-4.3-.5-.5-.3-.3-1.1.3-1.1z" fill="#18181b" />
    </g>
    <g v-else-if="name === 'friend-2'">
      <rect width="48" height="48" fill="#fdf2f8" />
      <path d="M9 48c1.2-8.4 7-13 15-13s13.8 4.6 15 13z" fill="#fbcfe8" />
      <path d="M10.6 30C9.2 19.6 15 12 24 12s14.8 7.6 13.4 18c-.4 2.8-1.4 4.8-2.6 6.2l-3-8.2H16.2l-3 8.2c-1.2-1.4-2.2-3.4-2.6-6.2z" fill="#f9a8d4" />
      <ellipse cx="24" cy="26.6" rx="8" ry="7.6" fill="#fff1ea" />
      <path d="M15.6 24.8c2-5.4 5-7.6 8.4-7.6s6.4 2.2 8.4 7.6c-2.2-1.2-4.2-2.6-5.6-4.6-1 2.4-4 3.8-7 3.8-1.8 0-3.2.2-4.2.8z" fill="#f472b6" />
      <circle cx="20.8" cy="27.6" r="1.4" fill="#be185d" />
      <circle cx="27.2" cy="27.6" r="1.4" fill="#be185d" />
    </g>
    <g v-else-if="name === 'friend-3'">
      <rect width="48" height="48" fill="#27272a" />
      <path d="M7 48c1.6-10 8-15.4 17-15.4S39.4 38 41 48z" fill="#09090b" />
      <path d="M12.4 31c-1.2-10.4 4-18.6 11.6-18.6S36.8 20.6 35.6 31c-1.4 2.4-3.6 3.6-6 3.8H18.4c-2.4-.2-4.6-1.4-6-3.8z" fill="#3f3f46" />
      <ellipse cx="24" cy="27" rx="6.8" ry="7.6" fill="#d6c4b8" />
      <path d="M16.6 26c1-6.4 4-9.8 7.4-9.8s6.4 3.4 7.4 9.8c-2.6-2.2-4.4-4.6-5.4-6.8-1.6 2.6-5.2 5.4-9.4 6.8z" fill="#09090b" />
    </g>
    <g v-else-if="name === 'friend-4'">
      <rect width="48" height="48" fill="#c7d2fe" />
      <path d="M9 48c1.4-8.6 7.2-13.4 15-13.4S37.6 39.4 39 48z" fill="#4338ca" />
      <circle cx="24" cy="24.6" r="8.4" fill="#f5e1d3" />
      <path d="M14.8 23.4c.6-6.8 4.4-10.6 9.2-10.6s8.6 3.8 9.2 10.6c-1.8-1.8-4.2-3.4-6.6-4.2-.8 1.8-3.4 3.4-6.4 3.8-2.4.3-4.2-.1-5.4.4z" fill="#6b7280" />
      <path d="M33.2 23.4c1.6 2.6 1.8 6.4.6 9.6-.6-2.6-1.6-4.8-3-6.4z" fill="#6b7280" />
    </g>
  </svg>
</template>

<style scoped>
.chrome-icon {
  display: block;
  flex: none;
  overflow: visible;
}
</style>
