<script setup lang="ts">
import type { ArchiveReviewAsset } from '../../../shared/campaign-archive-review'
import { Play, RefreshCw } from '@lucide/vue'
import { onBeforeUnmount, shallowRef, useTemplateRef } from 'vue'
import { Button } from '../ui/button'

defineProps<{ asset: ArchiveReviewAsset, poster?: string }>()
const playing = shallowRef(false)
const failed = shallowRef(false)
const attempt = shallowRef(0)
const video = useTemplateRef<HTMLMediaElement>('video')

function retry() {
  failed.value = false
  attempt.value++
}

onBeforeUnmount(() => {
  if (!video.value)
    return
  video.value.pause()
  video.value.removeAttribute('src')
  video.value.load()
})
</script>

<template>
  <div class="archive-media" :class="{ 'is-audio': asset.kind === 'audio' }">
    <div v-if="failed" class="media-fallback" role="alert">
      <p>{{ asset.kind === 'video' ? '视频暂时无法播放' : '素材暂时无法预览' }}</p>
      <Button type="button" variant="outline" @click="retry">
        <RefreshCw :size="16" />重新加载
      </Button>
      <a :href="asset.url" target="_blank" rel="noreferrer">打开原件</a>
    </div>
    <template v-else-if="asset.kind === 'video'">
      <video v-if="playing" :key="attempt" ref="video" :src="asset.url" :poster="poster" controls playsinline autoplay preload="none" :aria-label="asset.label" @error="failed = true" />
      <button v-else class="media-play" type="button" aria-label="播放送审视频" @click="playing = true">
        <img v-if="poster" :src="poster" alt="" decoding="async">
        <span class="play-label"><span class="play-icon"><Play :size="24" fill="currentColor" /></span><strong>播放送审视频</strong><small>点击后加载 · 可全屏查看</small></span>
      </button>
    </template>
    <audio v-else-if="asset.kind === 'audio'" :key="attempt" ref="video" :src="asset.url" controls preload="none" :aria-label="asset.label" @error="failed = true" />
    <img v-else :key="attempt" :src="asset.url" :alt="asset.label" decoding="async" @error="failed = true">
  </div>
</template>

<style scoped>
.archive-media { position: relative; display: grid; place-items: center; overflow: hidden; aspect-ratio: 16 / 9; border-radius: 8px; background: var(--media-background); }
.archive-media > img, .archive-media video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.archive-media.is-audio { aspect-ratio: auto; min-height: 150px; }
.archive-media audio { width: min(90%, 480px); }
.media-play { position: relative; display: grid; place-items: center; width: 100%; height: 100%; padding: 0; border: 0; color: white; background: transparent; cursor: pointer; }
.media-play > img { position: absolute; width: 100%; height: 100%; object-fit: contain; }
.play-label {
  z-index: 1;
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 12px 18px;
  border-radius: var(--radius-panel);
  color: var(--ylf-glass-hud-text);
  background: var(--ylf-glass-hud-bg);
  -webkit-backdrop-filter: var(--ylf-glass-hud-blur);
  backdrop-filter: var(--ylf-glass-hud-blur);
  box-shadow: var(--ylf-glass-shadow);
}
.play-label strong { font-size: 16px; }
.play-label small { font-size: 12px; color: rgb(255 255 255 / 85%); }
.play-icon { display: grid; place-items: center; width: 52px; height: 52px; border: 1px solid rgb(255 255 255 / 65%); border-radius: 50%; background: rgb(255 255 255 / 15%); }
.media-play:is(:hover, :focus-visible) .play-icon { color: var(--accent-foreground); background: var(--interactive); }
.media-play:focus-visible { outline: 3px solid var(--interactive); outline-offset: -3px; }
.media-fallback { display: grid; justify-items: center; gap: 12px; padding: 20px; color: #fff; font-size: 14px; }
.media-fallback p { margin: 0; }
.media-fallback a { color: #fff; text-decoration: underline; }
</style>
