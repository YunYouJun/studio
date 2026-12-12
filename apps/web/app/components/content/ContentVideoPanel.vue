<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { ExternalLink, Film, RefreshCw, Smartphone } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import VideoReviewNotes from './VideoReviewNotes.vue'

const props = defineProps<{ campaign: Campaign }>()
const emit = defineEmits<{ changed: [] }>()
const selectedId = shallowRef('')
const mounted = shallowRef(false)
const timeMs = shallowRef(0)
const failed = shallowRef(false)
const video = useTemplateRef<HTMLVideoElement>('video')
const content = computed(() => props.campaign.content!)
const primaryPreview = computed(() => content.value.videoPreviews.find(item => item.id === selectedId.value) ?? content.value.videoPreviews[0])
const asset = computed(() => props.campaign.assets.find(item => item.assetId === primaryPreview.value?.assetId && item.kind === 'video'))
const mediaUrl = computed(() => asset.value?.sha256 ? `/api/drive/items/${encodeURIComponent(asset.value.assetId)}/download?sha256=${asset.value.sha256}` : undefined)
const portraitPreviewTo = computed(() => {
  if (!mediaUrl.value)
    return undefined
  const label = primaryPreview.value ? `${props.campaign.title} · ${primaryPreview.value.label}` : props.campaign.title
  return {
    path: '/portrait-preview',
    query: {
      label,
      src: mediaUrl.value,
    },
  }
})
const editorUrl = computed(() => {
  try {
    const url = new URL(primaryPreview.value?.previewUrl ?? '')
    return ['http:', 'https:'].includes(url.protocol) ? url : undefined
  }
  catch { return undefined }
})
const localPreviewAvailable = computed(() => mounted.value && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && ['localhost', '127.0.0.1', '[::1]'].includes(editorUrl.value?.hostname ?? ''))
onMounted(() => {
  mounted.value = true
})
watch(mediaUrl, () => {
  timeMs.value = 0
  failed.value = false
})
function seek(ms: number) {
  if (video.value) {
    video.value.currentTime = ms / 1000
    timeMs.value = ms
  }
}
onBeforeUnmount(() => {
  video.value?.pause()
})
</script>

<template>
  <section class="content-video-panel">
    <label v-if="content.videoPreviews.length > 1">审阅版本
      <select v-model="selectedId" class="ui-select" aria-label="选择审阅视频">
        <option v-for="preview in content.videoPreviews" :key="preview.id" :value="preview.id">{{ preview.label }} · {{ preview.aspectRatio }}</option>
      </select>
    </label>
    <div class="video-stage">
      <video v-if="mediaUrl && !failed" :key="mediaUrl" ref="video" :src="mediaUrl" controls playsinline preload="metadata" :aria-label="primaryPreview?.label" @timeupdate="timeMs = ($event.target as HTMLVideoElement).currentTime * 1000" @error="failed = true" />
      <iframe
        v-else-if="localPreviewAvailable && editorUrl"
        :src="editorUrl.href"
        :title="primaryPreview?.label"
        allow="autoplay"
      />
      <div v-else class="video-stage-fallback">
        <Film :size="34" />
        <strong>{{ primaryPreview?.label ?? '等待视频预览' }}</strong>
        <p>{{ primaryPreview?.artifactRef ?? '上传成片后只保存 Drive asset ID，不在 Studio 复制视频文件。' }}</p>
        <button v-if="failed" type="button" @click="failed = false">
          播放失败，重新加载
        </button>
        <a v-if="editorUrl" :href="editorUrl.href" target="_blank" rel="noreferrer">
          打开制作预览 <ExternalLink :size="14" />
        </a>
      </div>
    </div>

    <div v-if="primaryPreview" class="video-readout">
      <div><span>MASTER</span><strong>{{ primaryPreview.aspectRatio }}</strong></div>
      <div><span>DURATION</span><strong>{{ (primaryPreview.durationMs / 1000).toFixed(2) }}s</strong></div>
      <div><span>STATE</span><strong>{{ primaryPreview.status }}</strong></div>
      <div><span>SOURCE</span><strong>REV {{ primaryPreview.sourceRevision }}</strong></div>
    </div>

    <div v-if="portraitPreviewTo" class="video-tool-handoff">
      <NuxtLink :to="portraitPreviewTo" class="video-handoff-link focus-ring">
        <Smartphone :size="14" />
        <span>在竖屏预览检查抖音 / 小红书遮挡</span>
      </NuxtLink>
    </div>

    <VideoReviewNotes v-if="primaryPreview" :campaign="campaign" :preview="primaryPreview" :time-ms="timeMs" @changed="emit('changed')" @seek="seek" />
    <div class="variant-list">
      <header>
        <div><RefreshCw :size="16" /><strong>平台重构，不复制母稿</strong></div>
        <span>{{ content.variants.length }} VARIANTS</span>
      </header>
      <article v-for="variant in content.variants" :key="variant.id">
        <div class="variant-title">
          <span>{{ variant.platform.toUpperCase() }} / {{ variant.aspectRatio }}</span>
          <strong>{{ variant.label }}</strong>
          <p>复用 {{ variant.sharedBeatIds.length }} 个主节拍 · 目标 {{ Math.round(variant.durationTargetMs / 1000) }} 秒 · {{ variant.strategy }}</p>
        </div>
        <ul>
          <li v-for="note in variant.notes" :key="note">
            {{ note }}
          </li>
        </ul>
      </article>
    </div>
  </section>
</template>

<style scoped>
.content-video-panel {
  display: grid;
  gap: 16px;
}

.video-stage {
  position: relative;
  overflow: hidden;
  min-height: 360px;
  border: 1px solid var(--line-strong);
  background:
    linear-gradient(125deg, transparent 46%, rgb(var(--warning-rgb) / 0.08) 46% 52%, transparent 52%),
    var(--media-background);
}

.video-stage iframe,
.video-stage video {
  width: 100%;
  height: min(64vh, 690px);
  border: 0;
  object-fit: contain;
}

.video-stage-fallback {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 12px;
  padding: clamp(28px, 6vw, 72px);
}

.video-stage-fallback svg {
  color: var(--warning);
}

.video-stage-fallback strong {
  font-family: var(--font-sans);
  font-size: clamp(1.5rem, 3.2vw, 2.6rem);
}

.video-stage-fallback p {
  max-width: 640px;
  margin: 0;
  color: var(--ink-soft);
  line-height: 1.7;
}

.video-stage-fallback a {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--interactive-strong);
  font-size: var(--text-sm);
  font-weight: 700;
}

.video-readout {
  display: grid;
  border: 1px solid var(--line);
  grid-template-columns: repeat(4, 1fr);
}

.video-readout > div {
  padding: 13px 15px;
  border-right: 1px solid var(--line);
}

.video-readout > div:last-child {
  border-right: 0;
}

.video-readout span,
.variant-list > header > span,
.variant-title > span {
  display: block;
  color: var(--ink-soft);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  letter-spacing: 0.04em;
}

.video-readout strong {
  display: block;
  margin-top: 7px;
  color: var(--interactive-strong);
}

.video-tool-handoff {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.video-handoff-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--interactive-strong);
  background: var(--surface);
  font-size: var(--text-xs);
  font-weight: 650;
  transition: background-color 100ms ease, border-color 100ms ease;
}

.video-handoff-link:hover {
  border-color: rgb(var(--interactive-rgb) / 0.45);
  background: var(--selection-background);
}

.variant-list {
  border: 1px solid var(--line);
}

.variant-list > header,
.variant-list > article {
  display: grid;
  gap: 22px;
  padding: 18px;
  grid-template-columns: minmax(220px, 0.72fr) 1fr;
}

.variant-list > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--line);
}

.variant-list > header > div {
  display: flex;
  align-items: center;
  gap: 9px;
}

.variant-title strong {
  display: block;
  margin-top: 10px;
}

.variant-title p,
.variant-list ul {
  margin: 8px 0 0;
  color: var(--ink-soft);
  font-size: 0.74rem;
  line-height: 1.7;
}

.variant-list ul {
  display: grid;
  gap: 7px;
  padding-left: 18px;
}

@media (max-width: 720px) {
  .video-readout {
    grid-template-columns: repeat(2, 1fr);
  }

  .video-readout > div:nth-child(2) {
    border-right: 0;
  }

  .video-readout > div:nth-child(-n + 2) {
    border-bottom: 1px solid var(--line);
  }

  .variant-list > article {
    grid-template-columns: 1fr;
  }
}
</style>
