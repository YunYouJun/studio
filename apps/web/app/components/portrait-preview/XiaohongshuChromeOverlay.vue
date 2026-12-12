<script setup lang="ts">
import type { PortraitStressOptions } from '#shared/portrait-preview'
import { computed, shallowRef } from 'vue'
import PlatformChromeIcon from './PlatformChromeIcons.vue'

/**
 * Xiaohongshu video-note player chrome. Shares the `--u` / `--footer-h` layout contract with
 * DouyinChromeOverlay: one unit = one logical pixel of the 1080x1920 frame.
 */
const props = withDefaults(defineProps<{
  stress: PortraitStressOptions
  /** Playback progress 0..1. */
  progress?: number
}>(), {
  progress: 0,
})

const liked = shallowRef(false)
const chromeOpacity = computed(() => Math.max(0, Math.min(100, props.stress.chromeOpacity)) / 100)
const progressPct = computed(() => `${(Math.max(0, Math.min(1, props.progress)) * 100).toFixed(2)}%`)
const likeCount = computed(() => liked.value ? '1025' : '1024')

const bodyShort = '不靠反复重抽，靠音色锚点锁住 AI 配音的尾音。'
const bodyLong = '不靠反复重抽，靠音色锚点 seed=45 + 0.18s 非对称裁剪 + 四道自动化门禁，把 AI 配音的尾音、停顿和情绪一次锁稳。整条口播工作流已经开源，附完整参数表和踩坑记录，收藏起来慢慢看。'
</script>

<template>
  <div class="xhs-chrome" :style="{ opacity: chromeOpacity }">
    <div class="xhs-shade xhs-shade--top" aria-hidden="true" />
    <div class="xhs-shade xhs-shade--bottom" aria-hidden="true" />

    <div class="xhs-topbar" aria-hidden="true">
      <span class="xhs-top-icon xhs-top-icon--back">
        <PlatformChromeIcon name="chevron-left" />
      </span>
      <span class="xhs-top-actions">
        <span class="xhs-top-icon"><PlatformChromeIcon name="search" /></span>
        <span class="xhs-top-icon"><PlatformChromeIcon name="more-dots" /></span>
      </span>
    </div>

    <div class="xhs-info" aria-hidden="true">
      <div class="xhs-author">
        <span class="xhs-avatar"><PlatformChromeIcon name="creator" /></span>
        <span class="xhs-name">云游君</span>
        <span class="xhs-follow">关注</span>
      </div>
      <p class="xhs-title">
        给 AI 配音写单元测试，告别玄学重抽
      </p>
      <p class="xhs-body" :class="{ 'is-long': stress.captionLong }">
        {{ stress.captionLong ? bodyLong : bodyShort }}
        <span class="xhs-tags">#口播工作流 #AI效率</span>
      </p>
      <div class="xhs-meta">
        <span>12-11</span><span class="xhs-meta-dot" /><span>上海</span>
      </div>
      <div v-if="stress.aiNotice" class="xhs-ai-tag">
        <PlatformChromeIcon name="info" class="xhs-ai-icon" />
        <span>作者声明：笔记含 AI 合成内容</span>
      </div>
    </div>

    <div class="xhs-progress" aria-hidden="true">
      <span class="xhs-progress-fill" :style="{ width: progressPct }" />
    </div>

    <footer class="xhs-footer">
      <div class="xhs-footer-row">
        <span class="xhs-input" aria-hidden="true">
          <PlatformChromeIcon name="pen" class="xhs-input-icon" />
          <span>说点什么...</span>
        </span>
        <button
          type="button"
          class="xhs-action xhs-action--like"
          :class="{ 'is-active': liked }"
          :aria-pressed="liked"
          aria-label="切换点赞预览"
          @click="liked = !liked"
        >
          <PlatformChromeIcon name="xhs-heart" :active="liked" class="xhs-action-icon" />
          <span>{{ likeCount }}</span>
        </button>
        <span class="xhs-action" aria-hidden="true">
          <PlatformChromeIcon name="xhs-star" class="xhs-action-icon" />
          <span>356</span>
        </span>
        <span class="xhs-action" aria-hidden="true">
          <PlatformChromeIcon name="xhs-comment" class="xhs-action-icon" />
          <span>88</span>
        </span>
        <span class="xhs-action" aria-hidden="true">
          <PlatformChromeIcon name="xhs-share" class="xhs-action-icon" />
        </span>
      </div>
      <span class="xhs-home-indicator" aria-hidden="true" />
    </footer>
  </div>
</template>

<style scoped>
.xhs-chrome {
  position: absolute;
  inset: 0;
  z-index: 3;
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif;
  pointer-events: none;
  user-select: none;
  transition: opacity var(--motion-fast, 150ms) ease;
}

.xhs-shade {
  position: absolute;
  right: 0;
  left: 0;
}

.xhs-shade--top {
  top: 0;
  height: calc(var(--u) * 320);
  background: linear-gradient(180deg, rgb(0 0 0 / 0.32), rgb(0 0 0 / 0));
}

.xhs-shade--bottom {
  bottom: var(--footer-h);
  height: calc(var(--u) * 640);
  background: linear-gradient(0deg, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0));
}

.xhs-topbar {
  position: absolute;
  top: calc(var(--u) * 168);
  right: calc(var(--u) * 22);
  left: calc(var(--u) * 20);
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: calc(var(--u) * 82);
}

.xhs-top-actions {
  display: flex;
  gap: calc(var(--u) * 14);
}

.xhs-top-icon {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 76);
  height: calc(var(--u) * 76);
  font-size: calc(var(--u) * 50);
  filter: drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 4) rgb(0 0 0 / 0.35));
}

.xhs-info {
  position: absolute;
  right: calc(var(--u) * 60);
  bottom: calc(var(--footer-h) + var(--u) * 36);
  left: calc(var(--u) * 38);
  display: flex;
  flex-direction: column;
  gap: calc(var(--u) * 14);
  text-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 4) rgb(0 0 0 / 0.4);
}

.xhs-author {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 16);
  margin-bottom: calc(var(--u) * 4);
}

.xhs-avatar {
  width: calc(var(--u) * 68);
  height: calc(var(--u) * 68);
  overflow: hidden;
  border: calc(var(--u) * 3) solid rgb(255 255 255 / 0.9);
  border-radius: 50%;
  font-size: calc(var(--u) * 62);
}

.xhs-name {
  font-size: calc(var(--u) * 32);
  font-weight: 600;
}

.xhs-follow {
  padding: calc(var(--u) * 8) calc(var(--u) * 26);
  border-radius: 999px;
  background: #ff2442;
  font-size: calc(var(--u) * 26);
  font-weight: 600;
  line-height: 1.1;
  text-shadow: none;
}

.xhs-title {
  margin: 0;
  font-size: calc(var(--u) * 35);
  font-weight: 700;
  line-height: 1.3;
}

.xhs-body {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  font-size: calc(var(--u) * 30);
  line-height: 1.45;
  color: rgb(255 255 255 / 0.92);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  line-clamp: 1;
}

.xhs-body.is-long {
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

.xhs-tags {
  color: #c9dcff;
  font-weight: 500;
}

.xhs-meta {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 10);
  color: rgb(255 255 255 / 0.62);
  font-size: calc(var(--u) * 24);
}

.xhs-meta-dot {
  width: calc(var(--u) * 5);
  height: calc(var(--u) * 5);
  border-radius: 50%;
  background: currentColor;
}

.xhs-ai-tag {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: calc(var(--u) * 8);
  padding: calc(var(--u) * 8) calc(var(--u) * 16);
  border-radius: calc(var(--u) * 10);
  background: rgb(255 255 255 / 0.16);
  color: rgb(255 255 255 / 0.86);
  font-size: calc(var(--u) * 24);
  text-shadow: none;
}

.xhs-ai-icon {
  font-size: calc(var(--u) * 28);
}

.xhs-progress {
  position: absolute;
  right: 0;
  bottom: var(--footer-h);
  left: 0;
  height: max(1px, calc(var(--u) * 3));
  background: rgb(255 255 255 / 0.2);
}

.xhs-progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: rgb(255 255 255 / 0.85);
}

.xhs-footer {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: var(--footer-h);
  background: #0e0e10;
}

.xhs-footer-row {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 18);
  height: calc(var(--u) * 120);
  padding: 0 calc(var(--u) * 30);
}

.xhs-input {
  display: flex;
  flex: 1;
  align-items: center;
  gap: calc(var(--u) * 10);
  min-width: 0;
  height: calc(var(--u) * 76);
  padding: 0 calc(var(--u) * 24);
  border-radius: 999px;
  background: rgb(255 255 255 / 0.13);
  color: rgb(255 255 255 / 0.6);
  font-size: calc(var(--u) * 27);
  white-space: nowrap;
}

.xhs-input-icon {
  font-size: calc(var(--u) * 32);
}

.xhs-action {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 6);
  padding: 0;
  border: 0;
  background: none;
  color: rgb(255 255 255 / 0.92);
  font: inherit;
  font-size: calc(var(--u) * 26);
  font-weight: 500;
}

.xhs-action--like {
  cursor: pointer;
  pointer-events: auto;
}

.xhs-action--like:focus-visible {
  outline: 2px solid #ff2442;
  outline-offset: 2px;
  border-radius: 4px;
}

.xhs-action-icon {
  font-size: calc(var(--u) * 54);
}

.xhs-action--like.is-active .xhs-action-icon {
  animation: xhs-like-pop 320ms ease-out;
}

@keyframes xhs-like-pop {
  40% {
    transform: scale(1.25);
  }
}

.xhs-home-indicator {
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
  .xhs-action--like.is-active .xhs-action-icon {
    animation: none;
  }
}
</style>
