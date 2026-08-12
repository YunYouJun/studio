<script setup lang="ts">
import type { CampaignContentSource } from '@yunyoujun/studio-core'
import { ExternalLink, Film, RefreshCw } from '@lucide/vue'
import { computed, onMounted, shallowRef } from '#imports'

interface Props {
  content: CampaignContentSource
}

const props = defineProps<Props>()
const localPreviewAvailable = shallowRef(false)
const primaryPreview = computed(() => props.content.videoPreviews[0])

onMounted(() => {
  localPreviewAvailable.value = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
    && Boolean(primaryPreview.value?.previewUrl?.startsWith('http://localhost:'))
})
</script>

<template>
  <section class="content-video-panel">
    <div class="video-stage" :data-aspect="primaryPreview?.aspectRatio ?? '16:9'">
      <iframe
        v-if="localPreviewAvailable && primaryPreview?.previewUrl"
        :src="primaryPreview.previewUrl"
        :title="primaryPreview.label"
        allow="autoplay"
      />
      <div v-else class="video-stage-fallback">
        <Film :size="34" />
        <strong>{{ primaryPreview?.label ?? '等待视频预览' }}</strong>
        <p>{{ primaryPreview?.artifactRef ?? '上传成片后只保存 Drive asset ID，不在 Studio 复制视频文件。' }}</p>
        <a v-if="primaryPreview?.previewUrl" :href="primaryPreview.previewUrl" target="_blank" rel="noreferrer">
          打开本地 HyperFrames <ExternalLink :size="14" />
        </a>
      </div>
    </div>

    <div v-if="primaryPreview" class="video-readout">
      <div><span>MASTER</span><strong>{{ primaryPreview.aspectRatio }}</strong></div>
      <div><span>DURATION</span><strong>{{ (primaryPreview.durationMs / 1000).toFixed(2) }}s</strong></div>
      <div><span>STATE</span><strong>{{ primaryPreview.status }}</strong></div>
      <div><span>SOURCE</span><strong>REV {{ primaryPreview.sourceRevision }}</strong></div>
    </div>

    <div class="variant-list">
      <header>
        <div><RefreshCw :size="16" /><strong>平台重构，不复制母稿</strong></div>
        <span>{{ props.content.variants.length }} VARIANTS</span>
      </header>
      <article v-for="variant in props.content.variants" :key="variant.id">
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

.video-stage iframe {
  width: 100%;
  height: min(64vh, 690px);
  border: 0;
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
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: clamp(1.7rem, 4vw, 3.6rem);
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
  color: var(--interactive);
  font-size: 0.76rem;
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
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.62rem;
  letter-spacing: 0.08em;
}

.video-readout strong {
  display: block;
  margin-top: 7px;
  color: var(--interactive);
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
