<script setup lang="ts">
import type { PortraitStressOptions } from '#shared/portrait-preview'
import type { PlatformChromeIconName } from './PlatformChromeIcons.vue'
import { computed } from 'vue'
import PlatformChromeIcon from './PlatformChromeIcons.vue'

/**
 * Douyin full-screen player chrome, calibrated against a real iPhone 19.5:9 owner-view screenshot.
 * Layout units: `--u` = one logical pixel of the 1080x1920 video frame (set by PortraitPhoneStage);
 * vertical offsets are measured from the video viewport bottom (`--footer-h`), horizontal ones from the
 * physical screen edges, just like the real app anchors its UI.
 */
const props = withDefaults(defineProps<{
  variant: 'viewer' | 'owner'
  stress: PortraitStressOptions
  playing?: boolean
  /** Playback progress 0..1. */
  progress?: number
  compact?: boolean
}>(), {
  playing: false,
  progress: 0,
  compact: false,
})

interface RailAction {
  icon: PlatformChromeIconName
  label: string
  /** Icon centre, logical px above the video viewport bottom. */
  center: number
  size: number
}

interface FriendChip {
  avatar: PlatformChromeIconName
  center: number
  x: number
  size: number
}

const isViewer = computed(() => props.variant === 'viewer')
const chromeOpacity = computed(() => Math.max(0, Math.min(100, props.stress.chromeOpacity)) / 100)
const progressPct = computed(() => `${(Math.max(0, Math.min(1, props.progress)) * 100).toFixed(2)}%`)

const railActions = computed<RailAction[]>(() => isViewer.value
  ? [
      { icon: 'dy-heart', label: '1.2万', center: 793, size: 88 },
      { icon: 'dy-comment', label: '328', center: 616, size: 84 },
      { icon: 'dy-star', label: '856', center: 449, size: 82 },
      { icon: 'dy-share', label: '412', center: 271, size: 84 },
    ]
  : [
      { icon: 'dy-heart', label: '23', center: 793, size: 88 },
      { icon: 'dy-comment', label: '4', center: 616, size: 84 },
      { icon: 'dy-star', label: '20', center: 449, size: 82 },
      { icon: 'dy-more', label: '更多', center: 271, size: 64 },
    ])

// Measured from the reference screenshot: centres 1248 / 1400 / 1555 / 1682 on the 1920 frame.
const ownerFriends: FriendChip[] = [
  { avatar: 'friend-1', center: 672, x: 88, size: 113 },
  { avatar: 'friend-2', center: 520, x: 88, size: 113 },
  { avatar: 'friend-3', center: 365, x: 88, size: 113 },
  { avatar: 'friend-4', center: 238, x: 71, size: 79 },
]
const viewerFriends: PlatformChromeIconName[] = ['friend-2', 'friend-1', 'friend-4']

const captionShort = '给 AI 配音写一套单元测试，告别反复重抽 #独立开发'
const captionLong = '给 AI 配音写单元测试：不靠反复重抽，靠音色锚点 seed=45 + 0.18s 非对称裁剪 + 四道自动化门禁，锁住尾音与情绪一致。整条口播工作流开源在仓库里，评论区聊聊你踩过的坑 #独立开发 #AI配音 #口播工作流'

function u(value: number): string {
  return `calc(var(--u) * ${value})`
}

function fromBottom(value: number): string {
  return `calc(var(--footer-h) + var(--u) * ${value})`
}

function railSlotStyle(action: Pick<RailAction, 'center' | 'size'>): Record<string, string> {
  return {
    bottom: fromBottom(action.center - action.size / 2),
    height: u(action.size),
  }
}

function friendStyle(chip: FriendChip): Record<string, string> {
  return {
    bottom: fromBottom(chip.center - chip.size / 2),
    height: u(chip.size),
    left: u(chip.x - chip.size / 2),
    width: u(chip.size),
  }
}
</script>

<template>
  <div
    class="dy-chrome"
    :class="[`is-${variant}`, { 'is-playing': playing, 'is-compact': compact }]"
    :style="{ opacity: chromeOpacity }"
    aria-hidden="true"
  >
    <div class="dy-shade dy-shade--top" />
    <div class="dy-shade dy-shade--bottom" />

    <!-- Top bar: y ~168..250 on the 1920 frame -->
    <div class="dy-topbar">
      <span class="dy-top-icon dy-top-icon--left">
        <PlatformChromeIcon :name="isViewer ? 'menu' : 'chevron-left'" />
      </span>
      <nav v-if="isViewer" class="dy-tabs">
        <span class="dy-tab">关注</span>
        <span class="dy-tab-divider" />
        <span class="dy-tab is-active">推荐</span>
      </nav>
      <span class="dy-top-icon dy-top-icon--right">
        <PlatformChromeIcon name="search" />
      </span>
    </div>

    <!-- Right action rail: x ~898..1020, anchored to the screen edge -->
    <div class="dy-rail">
      <div class="dy-rail-slot dy-rail-slot--avatar" :style="railSlotStyle({ center: 956, size: 104 })">
        <span class="dy-avatar">
          <PlatformChromeIcon name="creator" />
        </span>
        <span v-if="isViewer" class="dy-follow">
          <PlatformChromeIcon name="plus" />
        </span>
      </div>

      <div
        v-for="action in railActions"
        :key="action.icon"
        class="dy-rail-slot"
        :style="railSlotStyle(action)"
      >
        <span class="dy-rail-icon" :class="`dy-rail-icon--${action.icon}`" :style="{ fontSize: u(action.size) }">
          <PlatformChromeIcon :name="action.icon" />
        </span>
        <span class="dy-rail-label">{{ action.label }}</span>
      </div>

      <div class="dy-rail-slot dy-rail-slot--disc" :style="railSlotStyle({ center: 79, size: 108 })">
        <span class="dy-disc">
          <span class="dy-disc-face">
            <PlatformChromeIcon name="creator" />
          </span>
        </span>
        <span v-if="!compact" class="dy-note dy-note--a"><PlatformChromeIcon name="music-note" /></span>
        <span v-if="!compact" class="dy-note dy-note--b"><PlatformChromeIcon name="music-note" /></span>
      </div>
    </div>

    <!-- Owner / feedback state: left friend-like rail x 0..220, y >= 1185 -->
    <template v-if="!isViewer && stress.friendLikes">
      <span
        v-for="chip in ownerFriends"
        :key="chip.avatar"
        class="dy-friend"
        :class="{ 'is-small': chip.size < 100 }"
        :style="friendStyle(chip)"
      >
        <span class="dy-friend-face">
          <PlatformChromeIcon :name="chip.avatar" />
        </span>
        <span class="dy-friend-badge">
          <PlatformChromeIcon name="dy-heart" />
        </span>
      </span>
      <span class="dy-danmaku" :style="friendStyle({ avatar: 'friend-1', center: 113, x: 71, size: 79 })">弹</span>
    </template>

    <!-- Viewer state: author + caption + music + AI notice stacked above the progress track -->
    <div v-if="isViewer" class="dy-info">
      <div v-if="stress.friendLikes" class="dy-friend-strip">
        <span class="dy-friend-stack">
          <span v-for="avatar in viewerFriends" :key="avatar" class="dy-friend-mini">
            <PlatformChromeIcon :name="avatar" />
          </span>
        </span>
        <span class="dy-friend-text">3 位朋友赞过</span>
        <span class="dy-danmaku dy-danmaku--inline">弹</span>
      </div>
      <div class="dy-author">
        @云游君<span class="dy-author-time"> · 刚刚</span>
      </div>
      <p class="dy-caption" :class="{ 'is-long': stress.captionLong }">
        {{ stress.captionLong ? captionLong : captionShort }}
      </p>
      <div class="dy-music">
        <PlatformChromeIcon name="music-note" class="dy-music-icon" />
        <span class="dy-music-track">
          <span class="dy-music-marquee">@云游君创作的原声 - 小云梦工坊 · AI 配音工作流&emsp;@云游君创作的原声 - 小云梦工坊 · AI 配音工作流</span>
        </span>
      </div>
      <div v-if="stress.aiNotice" class="dy-ai-notice">
        <PlatformChromeIcon name="megaphone" class="dy-ai-icon" />
        <span>作者声明：内容由 AI 生成</span>
        <PlatformChromeIcon name="chevron-right" class="dy-ai-chevron" />
      </div>
    </div>
    <div v-else-if="stress.aiNotice" class="dy-ai-notice dy-ai-notice--owner">
      <PlatformChromeIcon name="megaphone" class="dy-ai-icon" />
      <span>作者声明：内容由 AI 生成</span>
      <PlatformChromeIcon name="chevron-right" class="dy-ai-chevron" />
    </div>

    <!-- Progress track at the video viewport bottom -->
    <div class="dy-progress">
      <span class="dy-progress-fill" :style="{ width: progressPct }" />
      <span class="dy-progress-dot" :style="{ left: progressPct }" />
    </div>

    <!-- Footer: opaque area below the video viewport (or overlaid on 9:16 screens) -->
    <footer class="dy-footer">
      <nav v-if="isViewer" class="dy-nav">
        <span class="dy-nav-item is-active">首页</span>
        <span class="dy-nav-item">朋友</span>
        <span class="dy-nav-item dy-nav-item--create">
          <span class="dy-create">
            <span class="dy-create-layer dy-create-layer--cyan" />
            <span class="dy-create-layer dy-create-layer--red" />
            <span class="dy-create-layer dy-create-layer--white">
              <PlatformChromeIcon name="plus" />
            </span>
          </span>
        </span>
        <span class="dy-nav-item">消息<span class="dy-nav-badge">3</span></span>
        <span class="dy-nav-item">我</span>
      </nav>
      <div v-else class="dy-owner-bar">
        <div class="dy-owner-views">
          <span class="dy-owner-stack">
            <span v-for="avatar in viewerFriends" :key="avatar" class="dy-owner-mini">
              <PlatformChromeIcon :name="avatar" />
            </span>
          </span>
          <span class="dy-owner-count">1893浏览</span>
          <PlatformChromeIcon name="chevron-up" class="dy-owner-chevron" />
        </div>
        <span class="dy-owner-public">公开</span>
      </div>
      <span class="dy-home-indicator" />
    </footer>
  </div>
</template>

<style scoped>
.dy-chrome {
  position: absolute;
  inset: 0;
  z-index: 3;
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif;
  pointer-events: none;
  user-select: none;
  transition: opacity var(--motion-fast, 150ms) ease;
}

.dy-shade {
  position: absolute;
  right: 0;
  left: 0;
}

.dy-shade--top {
  top: 0;
  height: calc(var(--u) * 330);
  background: linear-gradient(180deg, rgb(0 0 0 / 0.3), rgb(0 0 0 / 0));
}

.dy-shade--bottom {
  bottom: var(--footer-h);
  height: calc(var(--u) * 720);
  background: linear-gradient(0deg, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0));
}

.is-owner .dy-shade--bottom {
  height: calc(var(--u) * 260);
  background: linear-gradient(0deg, rgb(0 0 0 / 0.28), rgb(0 0 0 / 0));
}

/* Top bar */
.dy-topbar {
  position: absolute;
  top: calc(var(--u) * 168);
  right: 0;
  left: 0;
  height: calc(var(--u) * 82);
  display: flex;
  align-items: center;
  justify-content: center;
}

.dy-top-icon {
  position: absolute;
  top: 50%;
  display: grid;
  place-items: center;
  width: calc(var(--u) * 76);
  height: calc(var(--u) * 76);
  font-size: calc(var(--u) * 52);
  transform: translateY(-50%);
  filter: drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 4) rgb(0 0 0 / 0.35));
}

.dy-top-icon--left {
  left: calc(var(--u) * 20);
}

.dy-top-icon--right {
  right: calc(var(--u) * 35);
}

.dy-tabs {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 34);
  font-size: calc(var(--u) * 36);
  font-weight: 600;
  letter-spacing: 0.02em;
  text-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 4) rgb(0 0 0 / 0.45);
}

.dy-tab {
  position: relative;
  color: rgb(255 255 255 / 0.66);
}

.dy-tab.is-active {
  color: #fff;
  font-weight: 700;
}

.dy-tab.is-active::after {
  position: absolute;
  bottom: calc(var(--u) * -16);
  left: 50%;
  width: calc(var(--u) * 42);
  height: calc(var(--u) * 6);
  border-radius: 999px;
  background: #fff;
  content: '';
  transform: translateX(-50%);
}

.dy-tab-divider {
  width: 1px;
  height: calc(var(--u) * 26);
  background: rgb(255 255 255 / 0.35);
}

/* Right rail */
.dy-rail {
  position: absolute;
  top: 0;
  right: calc(var(--u) * 24);
  bottom: 0;
  width: calc(var(--u) * 98);
}

.dy-rail-slot {
  position: absolute;
  left: 0;
  width: 100%;
  display: flex;
  justify-content: center;
}

.dy-rail-icon {
  display: grid;
  place-items: center;
  color: rgb(255 255 255 / 0.94);
  filter: drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 5) rgb(0 0 0 / 0.32));
}

.dy-rail-icon--dy-more {
  color: #fff;
}

.dy-rail-label {
  position: absolute;
  top: calc(100% + var(--u) * 8);
  left: 50%;
  font-size: calc(var(--u) * 28);
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  transform: translateX(-50%);
  text-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 4) rgb(0 0 0 / 0.5);
}

.dy-avatar {
  width: calc(var(--u) * 104);
  height: calc(var(--u) * 104);
  overflow: hidden;
  border: calc(var(--u) * 4) solid #fff;
  border-radius: 50%;
  font-size: calc(var(--u) * 96);
  box-shadow: 0 calc(var(--u) * 4) calc(var(--u) * 12) rgb(0 0 0 / 0.28);
}

.dy-follow {
  position: absolute;
  bottom: calc(var(--u) * -20);
  left: 50%;
  display: grid;
  place-items: center;
  width: calc(var(--u) * 42);
  height: calc(var(--u) * 42);
  border-radius: 50%;
  background: #fe2c55;
  color: #fff;
  font-size: calc(var(--u) * 30);
  transform: translateX(-50%);
}

.dy-disc {
  position: relative;
  display: grid;
  place-items: center;
  width: calc(var(--u) * 108);
  height: calc(var(--u) * 108);
  border-radius: 50%;
  background:
    repeating-radial-gradient(circle at 50% 50%, rgb(255 255 255 / 0.05) 0 calc(var(--u) * 1.5), transparent calc(var(--u) * 1.5) calc(var(--u) * 5)),
    radial-gradient(circle at 50% 50%, #3a3a3e 0%, #161618 62%, #0b0b0c 100%);
  box-shadow: 0 calc(var(--u) * 4) calc(var(--u) * 12) rgb(0 0 0 / 0.35), inset 0 0 0 calc(var(--u) * 2) rgb(255 255 255 / 0.08);
  animation: dy-disc-spin 7s linear infinite;
  animation-play-state: paused;
}

.is-playing .dy-disc {
  animation-play-state: running;
}

.dy-disc-face {
  width: calc(var(--u) * 64);
  height: calc(var(--u) * 64);
  overflow: hidden;
  border-radius: 50%;
  font-size: calc(var(--u) * 64);
}

.dy-note {
  position: absolute;
  bottom: 70%;
  left: 0;
  font-size: calc(var(--u) * 26);
  color: rgb(255 255 255 / 0.85);
  opacity: 0;
}

.is-playing .dy-note {
  animation: dy-note-float 2.8s ease-out infinite;
}

.is-playing .dy-note--b {
  animation-delay: 1.4s;
}

@keyframes dy-disc-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes dy-note-float {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.6) rotate(-8deg);
  }

  25% {
    opacity: 0.95;
  }

  100% {
    opacity: 0;
    transform: translate(calc(var(--u) * -46), calc(var(--u) * -90)) scale(1.05) rotate(12deg);
  }
}

/* Owner friend rail */
.dy-friend {
  position: absolute;
  display: block;
}

.dy-friend-face {
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border: calc(var(--u) * 7) solid rgb(206 208 214 / 0.62);
  border-radius: 50%;
  font-size: calc(var(--u) * 100);
  box-shadow: 0 calc(var(--u) * 3) calc(var(--u) * 10) rgb(0 0 0 / 0.22);
}

.dy-friend-face :deep(.chrome-icon) {
  width: 100%;
  height: 100%;
}

.dy-friend-badge {
  position: absolute;
  top: calc(50% + var(--u) * 4);
  left: calc(50% + var(--u) * 27);
  display: grid;
  place-items: center;
  width: calc(var(--u) * 50);
  height: calc(var(--u) * 50);
  border-radius: 50%;
  background: #fe2c55;
  color: #fff;
  font-size: calc(var(--u) * 30);
  box-shadow: 0 0 0 calc(var(--u) * 3) rgb(255 255 255 / 0.92);
}

.dy-friend.is-small .dy-friend-face {
  border-width: calc(var(--u) * 5);
}

.dy-friend.is-small .dy-friend-badge {
  top: calc(50% + var(--u) * 2);
  left: calc(50% + var(--u) * 18);
  width: calc(var(--u) * 36);
  height: calc(var(--u) * 36);
  font-size: calc(var(--u) * 22);
}

.dy-danmaku {
  position: absolute;
  display: grid;
  place-items: center;
  border: calc(var(--u) * 2) solid rgb(255 255 255 / 0.18);
  border-radius: 50%;
  background: rgb(40 40 46 / 0.52);
  backdrop-filter: blur(6px);
  color: #fff;
  font-size: calc(var(--u) * 36);
  font-weight: 600;
  line-height: 1;
}

/* Viewer info block */
.dy-info {
  position: absolute;
  right: calc(var(--u) * 160);
  bottom: calc(var(--footer-h) + var(--u) * 34);
  left: calc(var(--u) * 38);
  display: flex;
  flex-direction: column;
  gap: calc(var(--u) * 14);
  text-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 4) rgb(0 0 0 / 0.42);
}

.dy-friend-strip {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 12);
  margin-bottom: calc(var(--u) * 6);
  font-size: calc(var(--u) * 27);
  font-weight: 500;
}

.dy-friend-stack {
  display: flex;
}

.dy-friend-mini {
  width: calc(var(--u) * 52);
  height: calc(var(--u) * 52);
  overflow: hidden;
  border: calc(var(--u) * 3) solid rgb(255 255 255 / 0.9);
  border-radius: 50%;
  font-size: calc(var(--u) * 52);
}

.dy-friend-mini + .dy-friend-mini {
  margin-left: calc(var(--u) * -16);
}

.dy-friend-mini :deep(.chrome-icon),
.dy-owner-mini :deep(.chrome-icon) {
  width: 100%;
  height: 100%;
}

.dy-danmaku--inline {
  position: static;
  width: calc(var(--u) * 58);
  height: calc(var(--u) * 58);
  margin-left: auto;
  font-size: calc(var(--u) * 28);
  text-shadow: none;
}

.dy-author {
  font-size: calc(var(--u) * 36);
  font-weight: 700;
  line-height: 1.2;
}

.dy-author-time {
  color: rgb(255 255 255 / 0.72);
  font-size: calc(var(--u) * 28);
  font-weight: 500;
}

.dy-caption {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  font-size: calc(var(--u) * 31);
  line-height: 1.42;
  color: rgb(255 255 255 / 0.95);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  line-clamp: 1;
}

.dy-caption.is-long {
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

.dy-music {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 10);
  font-size: calc(var(--u) * 28);
}

.dy-music-icon {
  font-size: calc(var(--u) * 28);
}

.dy-music-track {
  width: calc(var(--u) * 400);
  overflow: hidden;
  white-space: nowrap;
  mask-image: linear-gradient(90deg, transparent, #000 8%, #000 88%, transparent);
}

.dy-music-marquee {
  display: inline-block;
  padding-left: 8%;
  animation: dy-marquee 12s linear infinite;
  animation-play-state: paused;
}

.is-playing .dy-music-marquee {
  animation-play-state: running;
}

@keyframes dy-marquee {
  to {
    transform: translateX(-50%);
  }
}

.dy-ai-notice {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 10);
  color: rgb(255 255 255 / 0.76);
  font-size: calc(var(--u) * 28);
  line-height: 1;
}

.dy-ai-notice--owner {
  position: absolute;
  bottom: calc(var(--footer-h) + var(--u) * 18);
  left: calc(var(--u) * 38);
  text-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 4) rgb(0 0 0 / 0.42);
}

.dy-ai-icon {
  font-size: calc(var(--u) * 32);
}

.dy-ai-chevron {
  font-size: calc(var(--u) * 24);
}

/* Progress */
.dy-progress {
  position: absolute;
  right: 0;
  bottom: var(--footer-h);
  left: 0;
  height: max(1px, calc(var(--u) * 3));
  background: rgb(255 255 255 / 0.18);
}

.dy-progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: rgb(255 255 255 / 0.72);
}

.dy-progress-dot {
  position: absolute;
  top: 50%;
  width: calc(var(--u) * 10);
  height: calc(var(--u) * 10);
  border-radius: 50%;
  background: #fff;
  transform: translate(-50%, -50%);
}

/* Footer */
.dy-footer {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: var(--footer-h);
  background: #000;
}

.is-owner .dy-footer {
  background: #151516;
}

.dy-nav {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  align-items: center;
  height: calc(var(--u) * 116);
  padding: 0 calc(var(--u) * 16);
  font-size: calc(var(--u) * 33);
  font-weight: 500;
  color: rgb(255 255 255 / 0.62);
  text-align: center;
}

.dy-nav-item {
  position: relative;
  justify-self: center;
}

.dy-nav-item.is-active {
  color: #fff;
  font-weight: 700;
  font-size: calc(var(--u) * 35);
}

.dy-nav-badge {
  position: absolute;
  top: calc(var(--u) * -14);
  right: calc(var(--u) * -26);
  min-width: calc(var(--u) * 28);
  height: calc(var(--u) * 28);
  padding: 0 calc(var(--u) * 6);
  border-radius: 999px;
  background: #fe2c55;
  color: #fff;
  font-size: calc(var(--u) * 20);
  font-weight: 700;
  line-height: calc(var(--u) * 28);
}

.dy-create {
  position: relative;
  display: block;
  width: calc(var(--u) * 92);
  height: calc(var(--u) * 60);
}

.dy-create-layer {
  position: absolute;
  top: 0;
  bottom: 0;
  width: calc(var(--u) * 80);
  border-radius: calc(var(--u) * 14);
}

.dy-create-layer--cyan {
  left: 0;
  background: #25f4ee;
}

.dy-create-layer--red {
  right: 0;
  background: #fe2c55;
}

.dy-create-layer--white {
  left: 50%;
  display: grid;
  place-items: center;
  width: calc(var(--u) * 76);
  background: #fff;
  color: #111;
  font-size: calc(var(--u) * 36);
  transform: translateX(-50%);
}

.dy-owner-bar {
  display: flex;
  gap: calc(var(--u) * 20);
  height: calc(var(--u) * 98);
  margin: calc(var(--u) * 27) calc(var(--u) * 29) 0;
}

.dy-owner-views,
.dy-owner-public {
  display: flex;
  align-items: center;
  border-radius: calc(var(--u) * 24);
  background: #2a2a2d;
  font-size: calc(var(--u) * 35);
  font-weight: 500;
}

.dy-owner-views {
  flex: 1;
  gap: calc(var(--u) * 14);
  padding: 0 calc(var(--u) * 26) 0 calc(var(--u) * 20);
}

.dy-owner-stack {
  display: flex;
}

.dy-owner-mini {
  width: calc(var(--u) * 44);
  height: calc(var(--u) * 44);
  overflow: hidden;
  border: calc(var(--u) * 3) solid #2a2a2d;
  border-radius: 50%;
}

.dy-owner-mini + .dy-owner-mini {
  margin-left: calc(var(--u) * -14);
}

.dy-owner-count {
  flex: 1;
}

.dy-owner-chevron {
  font-size: calc(var(--u) * 36);
  color: rgb(255 255 255 / 0.86);
}

.dy-owner-public {
  justify-content: center;
  width: calc(var(--u) * 121);
}

.dy-home-indicator {
  position: absolute;
  bottom: calc(var(--u) * 20);
  left: 50%;
  width: 34%;
  height: max(2px, calc(var(--u) * 12));
  border-radius: 999px;
  background: rgb(255 255 255 / 0.88);
  transform: translateX(-50%);
}

@media (prefers-reduced-motion: reduce) {
  .dy-disc,
  .dy-music-marquee,
  .is-playing .dy-note {
    animation: none;
  }
}
</style>
