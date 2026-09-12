<script setup lang="ts">
import type { CampaignArchiveReview } from '../../../shared/campaign-archive-review'
import { FileText, Film, Image, Link2 } from '@lucide/vue'
import { computed, shallowRef, watch } from 'vue'
import PlatformLabel from '../PlatformLabel.vue'
import ArchiveMediaPreview from './ArchiveMediaPreview.vue'

const props = defineProps<{ review: CampaignArchiveReview }>()
const selectedItemId = shallowRef('')
const selectedAssetId = shallowRef('')
const item = computed(() => props.review.items.find(item => item.id === selectedItemId.value) ?? props.review.items[0])
const media = computed(() => item.value?.assets.filter(asset => asset.kind !== 'subtitle') ?? [])
const asset = computed(() => media.value.find(asset => asset.assetId === selectedAssetId.value) ?? media.value.find(asset => asset.kind === 'video') ?? media.value[0])
const cover = computed(() => media.value.find(asset => asset.kind === 'cover') ?? media.value.find(asset => asset.kind === 'image'))
watch(() => item.value?.id, () => {
  selectedAssetId.value = ''
})
</script>

<template>
  <section v-if="item" class="archive-review" aria-label="送审内容预览">
    <nav v-if="review.items.length > 1" class="review-items" aria-label="切换送审内容">
      <button v-for="entry in review.items" :key="entry.id" type="button" :aria-pressed="entry.id === item.id" @click="selectedItemId = entry.id">
        <PlatformLabel v-if="entry.platform" :platform="entry.platform" /><span v-else>{{ entry.title }}</span>
      </button>
    </nav>
    <div class="review-layout" :class="{ 'text-only': !asset }">
      <div v-if="asset" class="review-visual">
        <ArchiveMediaPreview :key="`${item.id}:${asset.assetId}`" :asset="asset" :poster="cover?.url" />
        <div class="review-media-toolbar">
          <nav class="review-media-tabs" aria-label="切换视频和封面">
            <button v-for="(entry, index) in media" :key="entry.assetId" type="button" :aria-pressed="entry.assetId === asset.assetId" :title="entry.label" @click="selectedAssetId = entry.assetId">
              <Film v-if="entry.kind === 'video'" :size="15" /><Image v-else :size="15" />
              {{ entry.kind === 'video' ? '视频' : entry.assetId === cover?.assetId ? '封面' : entry.kind === 'audio' ? '音频' : `图片 ${index + 1}` }}
            </button>
          </nav>
          <a :href="asset.url" target="_blank" rel="noreferrer">查看原件 ↗</a>
        </div>
        <p class="review-media-note">
          {{ asset.label }}
        </p>
        <p class="review-context">
          展示送审原件；平台封面裁切与发布页排版以投稿草稿为准。
        </p>
      </div>
      <article class="review-copy">
        <div class="review-copy-label">
          <PlatformLabel v-if="item.platform" :platform="item.platform" /><span v-else><FileText :size="15" />交接文案</span>
          <span>投稿预览</span>
        </div>
        <h3>{{ item.title }}</h3>
        <div class="review-body">
          {{ item.body }}
        </div>
        <details v-if="item.summary" class="review-summary">
          <summary>送审说明</summary><p>{{ item.summary }}</p>
        </details>
        <a v-if="item.destinationUrl" class="review-destination" :href="item.destinationUrl" rel="noreferrer" target="_blank"><Link2 :size="14" />{{ item.destinationUrl }}</a>
      </article>
    </div>
  </section>
</template>

<style scoped>
.archive-review { min-width: 0; }
.review-layout { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); align-items: start; gap: 26px; }
.review-layout.text-only { grid-template-columns: minmax(0, 1fr); }
.review-visual, .review-copy { min-width: 0; }
.review-items, .review-media-tabs { display: flex; gap: 5px; flex-wrap: wrap; }
.review-items { padding-bottom: 18px; }
.review-items button, .review-media-tabs button { display: inline-flex; align-items: center; gap: 6px; padding: 8px 11px; border: 1px solid transparent; border-radius: 5px; color: var(--ink-soft); background: transparent; font: inherit; font-size: 13px; cursor: pointer; }
button[aria-pressed='true'] { color: var(--interactive); background: var(--selection-background); }
button:hover { border-color: var(--line-strong); }
.review-media-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding-top: 10px; }
.review-media-toolbar a { color: var(--ink-soft); font-size: 12px; text-decoration: underline; text-underline-offset: 3px; }
.review-media-note { margin: 14px 0 5px; color: var(--ink-soft); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.review-context { margin: 0; color: var(--ink-faint); font-size: 12px; line-height: 1.7; }
.review-copy-label, .review-copy-label > span { display: flex; align-items: center; gap: 8px; }
.review-copy-label { justify-content: space-between; color: var(--ink-soft); font-size: 12px; }
.review-copy h3 { margin: 17px 0 16px; font-size: 21px; line-height: 1.5; letter-spacing: -0.025em; overflow-wrap: anywhere; }
.review-body { color: var(--ink); font-size: 14px; line-height: 1.85; white-space: pre-wrap; overflow-wrap: anywhere; }
.review-summary { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--line); font-size: 12px; line-height: 1.8; color: var(--ink-soft); }
.review-summary summary { cursor: pointer; }
.review-summary p { white-space: pre-wrap; margin-bottom: 0; }
.review-destination { display: flex; align-items: center; gap: 6px; margin-top: 14px; color: var(--interactive); font-size: 13px; overflow-wrap: anywhere; }
@media (max-width: 720px) {
  .review-layout { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .review-copy h3 { font-size: 20px; margin-top: 12px; }
}
</style>
