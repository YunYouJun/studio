<script setup lang="ts">
import type { PortraitStressOptions } from '#shared/portrait-preview'
import { computed } from 'vue'
import PlatformChromeIcon from './PlatformChromeIcons.vue'

/**
 * Xiaohongshu Discover two-column feed. The active note card exposes a `media` slot inside an
 * exact 3:4 box so the stage can mount the live video/image with `object-fit: cover`
 * (centre crop = logical y 240..1680 of the 1080x1920 master).
 */
const props = defineProps<{
  stress: PortraitStressOptions
}>()

const chromeOpacity = computed(() => Math.max(0, Math.min(100, props.stress.chromeOpacity)) / 100)
const activeTitle = computed(() => props.stress.captionLong
  ? '给 AI 配音写单元测试：音色锚点 + 非对称裁剪 + 四道门禁，小云说话终于不像机器人念经'
  : '给 AI 配音写单元测试，告别玄学重抽')

const categories = ['推荐', '视频', '直播', '学习', '科技', '穿搭', '美食']
</script>

<template>
  <div class="xhs-feed">
    <header class="xhs-feed-header" :style="{ opacity: chromeOpacity }" aria-hidden="true">
      <span class="xhs-feed-icon"><PlatformChromeIcon name="menu" /></span>
      <nav class="xhs-feed-tabs">
        <span class="xhs-feed-tab">关注</span>
        <span class="xhs-feed-tab is-active">发现</span>
        <span class="xhs-feed-tab">附近</span>
      </nav>
      <span class="xhs-feed-icon"><PlatformChromeIcon name="search" /></span>
    </header>
    <div class="xhs-feed-chips" :style="{ opacity: chromeOpacity }" aria-hidden="true">
      <span v-for="(category, index) in categories" :key="category" class="xhs-feed-chip" :class="{ 'is-active': index === 0 }">{{ category }}</span>
    </div>

    <div class="xhs-feed-grid">
      <div class="xhs-feed-column">
        <article class="xhs-card is-active">
          <div class="xhs-card-media xhs-card-media--live">
            <slot name="media" />
            <span class="xhs-card-play" aria-hidden="true"><PlatformChromeIcon name="play" /></span>
          </div>
          <div class="xhs-card-body">
            <p class="xhs-card-title">
              {{ activeTitle }}
            </p>
            <div class="xhs-card-meta">
              <span class="xhs-card-avatar"><PlatformChromeIcon name="creator" /></span>
              <span class="xhs-card-author">云游君</span>
              <span class="xhs-card-like">
                <PlatformChromeIcon name="xhs-heart" class="xhs-card-like-icon" />
                <span>1024</span>
              </span>
            </div>
          </div>
        </article>

        <article class="xhs-card" aria-hidden="true">
          <div class="xhs-card-media xhs-card-media--mock xhs-mock--wave">
            <svg class="xhs-mock-art" viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice">
              <rect width="120" height="160" fill="#fef3c7" />
              <g fill="#f59e0b">
                <rect v-for="bar in 11" :key="bar" :x="8 + (bar - 1) * 10" :y="80 - ((bar * 37) % 30) - 6" width="5" :height="((bar * 37) % 30) * 2 + 12" rx="2.5" />
              </g>
              <rect x="18" y="122" width="84" height="12" rx="6" fill="#fff" fill-opacity=".85" />
            </svg>
          </div>
          <div class="xhs-card-body">
            <p class="xhs-card-title">
              口播降噪三件套，录音小白也能用
            </p>
            <div class="xhs-card-meta">
              <span class="xhs-card-avatar xhs-card-avatar--alt"><PlatformChromeIcon name="friend-2" /></span>
              <span class="xhs-card-author">声音实验室</span>
              <span class="xhs-card-like"><PlatformChromeIcon name="xhs-heart" class="xhs-card-like-icon" /><span>562</span></span>
            </div>
          </div>
        </article>
      </div>

      <div class="xhs-feed-column">
        <article class="xhs-card" aria-hidden="true">
          <div class="xhs-card-media xhs-card-media--mock xhs-card-media--tall">
            <svg class="xhs-mock-art" viewBox="0 0 120 180" preserveAspectRatio="xMidYMid slice">
              <rect width="120" height="180" fill="#e0e7ff" />
              <rect x="14" y="30" width="92" height="64" rx="8" fill="#1e1b4b" />
              <rect x="22" y="42" width="40" height="5" rx="2.5" fill="#a5b4fc" />
              <rect x="22" y="53" width="58" height="5" rx="2.5" fill="#818cf8" />
              <rect x="22" y="64" width="30" height="5" rx="2.5" fill="#c7d2fe" />
              <rect x="22" y="75" width="48" height="5" rx="2.5" fill="#6366f1" />
              <circle cx="60" cy="132" r="22" fill="#fff" />
              <path d="M52 132h16M60 124v16" stroke="#6366f1" stroke-width="4" stroke-linecap="round" />
            </svg>
          </div>
          <div class="xhs-card-body">
            <p class="xhs-card-title">
              独立开发者的自动化工作台长什么样
            </p>
            <div class="xhs-card-meta">
              <span class="xhs-card-avatar xhs-card-avatar--alt"><PlatformChromeIcon name="friend-4" /></span>
              <span class="xhs-card-author">代码与咖啡</span>
              <span class="xhs-card-like"><PlatformChromeIcon name="xhs-heart" class="xhs-card-like-icon" /><span>2.3万</span></span>
            </div>
          </div>
        </article>

        <article class="xhs-card" aria-hidden="true">
          <div class="xhs-card-media xhs-card-media--mock">
            <svg class="xhs-mock-art" viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice">
              <rect width="120" height="160" fill="#dcfce7" />
              <circle cx="88" cy="40" r="18" fill="#fde68a" />
              <path d="M0 120 34 80l24 26 20-18 42 32v40H0z" fill="#22c55e" />
              <path d="M0 136 40 104l30 22 22-14 28 18v30H0z" fill="#15803d" />
            </svg>
          </div>
          <div class="xhs-card-body">
            <p class="xhs-card-title">
              周末带电脑去山里写代码
            </p>
          </div>
        </article>
      </div>
    </div>

    <footer class="xhs-feed-nav" :style="{ opacity: chromeOpacity }" aria-hidden="true">
      <div class="xhs-feed-nav-row">
        <span class="xhs-feed-nav-item is-active">首页</span>
        <span class="xhs-feed-nav-item">市集</span>
        <span class="xhs-feed-nav-item">
          <span class="xhs-feed-plus"><PlatformChromeIcon name="plus" /></span>
        </span>
        <span class="xhs-feed-nav-item">消息<span class="xhs-feed-nav-dot" /></span>
        <span class="xhs-feed-nav-item">我</span>
      </div>
      <span class="xhs-feed-home" />
    </footer>
  </div>
</template>

<style scoped>
.xhs-feed {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #f6f6f7;
  color: #222;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif;
  user-select: none;
}

.xhs-feed-header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  box-sizing: content-box;
  height: calc(var(--u) * 104);
  padding: calc(var(--u) * 132) calc(var(--u) * 34) 0;
  background: #fff;
}

.xhs-feed-icon {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 64);
  height: calc(var(--u) * 64);
  color: #333;
  font-size: calc(var(--u) * 48);
}

.xhs-feed-tabs {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 52);
  font-size: calc(var(--u) * 34);
  color: #8a8a8f;
}

.xhs-feed-tab {
  position: relative;
}

.xhs-feed-tab.is-active {
  color: #222;
  font-size: calc(var(--u) * 37);
  font-weight: 700;
}

.xhs-feed-tab.is-active::after {
  position: absolute;
  bottom: calc(var(--u) * -14);
  left: 50%;
  width: calc(var(--u) * 46);
  height: calc(var(--u) * 6);
  border-radius: 999px;
  background: #ff2442;
  content: '';
  transform: translateX(-50%);
}

.xhs-feed-chips {
  display: flex;
  flex: none;
  gap: calc(var(--u) * 40);
  height: calc(var(--u) * 76);
  align-items: center;
  padding: 0 calc(var(--u) * 34);
  overflow: hidden;
  background: #fff;
  color: #6b6b70;
  font-size: calc(var(--u) * 28);
  white-space: nowrap;
}

.xhs-feed-chip.is-active {
  color: #222;
  font-weight: 700;
}

.xhs-feed-grid {
  display: grid;
  flex: 1;
  grid-template-columns: 1fr 1fr;
  gap: calc(var(--u) * 12);
  min-height: 0;
  padding: calc(var(--u) * 12);
  overflow: hidden;
}

.xhs-feed-column {
  display: flex;
  flex-direction: column;
  gap: calc(var(--u) * 12);
  min-width: 0;
}

.xhs-card {
  flex: none;
  overflow: hidden;
  border-radius: calc(var(--u) * 16);
  background: #fff;
}

.xhs-card.is-active {
  box-shadow: 0 0 0 calc(var(--u) * 4) rgb(255 36 66 / 0.55), 0 calc(var(--u) * 8) calc(var(--u) * 24) rgb(255 36 66 / 0.12);
}

.xhs-card-media {
  position: relative;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  background: #111;
}

.xhs-card-media--tall {
  aspect-ratio: 2 / 3;
}

.xhs-card-media--live :deep(video),
.xhs-card-media--live :deep(img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 50%;
}

.xhs-mock-art {
  display: block;
  width: 100%;
  height: 100%;
}

.xhs-card-play {
  position: absolute;
  top: calc(var(--u) * 16);
  right: calc(var(--u) * 16);
  z-index: 3;
  display: grid;
  place-items: center;
  width: calc(var(--u) * 46);
  height: calc(var(--u) * 46);
  border-radius: 50%;
  background: rgb(0 0 0 / 0.42);
  color: #fff;
  font-size: calc(var(--u) * 24);
  pointer-events: none;
}

.xhs-card-body {
  padding: calc(var(--u) * 16) calc(var(--u) * 18) calc(var(--u) * 20);
}

.xhs-card-title {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: #222;
  font-size: calc(var(--u) * 28);
  font-weight: 600;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.xhs-card-meta {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 10);
  margin-top: calc(var(--u) * 14);
  color: #7a7a80;
  font-size: calc(var(--u) * 23);
}

.xhs-card-avatar {
  width: calc(var(--u) * 38);
  height: calc(var(--u) * 38);
  overflow: hidden;
  border-radius: 50%;
  font-size: calc(var(--u) * 38);
}

.xhs-card-author {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.xhs-card-like {
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 4);
}

.xhs-card-like-icon {
  font-size: calc(var(--u) * 30);
}

.xhs-feed-nav {
  position: relative;
  flex: none;
  height: var(--footer-h);
  border-top: 1px solid #ececef;
  background: #fff;
}

.xhs-feed-nav-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  align-items: center;
  height: calc(var(--u) * 116);
  color: #8a8a8f;
  font-size: calc(var(--u) * 32);
  text-align: center;
}

.xhs-feed-nav-item {
  position: relative;
  justify-self: center;
}

.xhs-feed-nav-item.is-active {
  color: #222;
  font-size: calc(var(--u) * 34);
  font-weight: 700;
}

.xhs-feed-nav-dot {
  position: absolute;
  top: calc(var(--u) * -4);
  right: calc(var(--u) * -14);
  width: calc(var(--u) * 14);
  height: calc(var(--u) * 14);
  border-radius: 50%;
  background: #ff2442;
}

.xhs-feed-plus {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 96);
  height: calc(var(--u) * 64);
  border-radius: calc(var(--u) * 20);
  background: #ff2442;
  color: #fff;
  font-size: calc(var(--u) * 38);
}

.xhs-feed-home {
  position: absolute;
  bottom: calc(var(--u) * 20);
  left: 50%;
  width: 34%;
  height: max(2px, calc(var(--u) * 12));
  border-radius: 999px;
  background: #111;
  transform: translateX(-50%);
}
</style>
