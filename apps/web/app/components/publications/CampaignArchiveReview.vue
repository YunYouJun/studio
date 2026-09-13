<script setup lang="ts">
import type { ArchiveReviewItem, CampaignArchiveReview } from '../../../shared/campaign-archive-review'
import { FileText, Film, Image, Link2, Pencil, Save } from '@lucide/vue'
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'
import PlatformLabel from '../PlatformLabel.vue'
import { Button } from '../ui/button'
import { Textarea } from '../ui/textarea'
import ArchiveMediaPreview from './ArchiveMediaPreview.vue'

const props = defineProps<{ review: CampaignArchiveReview, editable?: boolean, pending?: boolean }>()
const emit = defineEmits<{ saveCaption: [item: ArchiveReviewItem, body: string] }>()
const editing = defineModel<boolean>('editing', { default: false })
const caption = shallowRef('')
const captionInput = useTemplateRef<InstanceType<typeof Textarea>>('captionInput')
const selectedItemId = shallowRef('')
const selectedAssetId = shallowRef('')
const item = computed(() => props.review.items.find(item => item.id === selectedItemId.value) ?? props.review.items[0])
const media = computed(() => item.value?.assets.filter(asset => asset.kind !== 'subtitle') ?? [])
const asset = computed(() => media.value.find(asset => asset.assetId === selectedAssetId.value) ?? media.value.find(asset => asset.kind === 'video') ?? media.value[0])
const cover = computed(() => media.value.find(asset => asset.kind === 'cover') ?? media.value.find(asset => asset.kind === 'image'))
watch(() => item.value?.id, () => {
  selectedAssetId.value = ''
  editing.value = false
})

watch(editing, async (value) => {
  if (!value)
    return
  caption.value = item.value?.body ?? ''
  await nextTick()
  if (editing.value)
    captionInput.value?.$el.focus()
})

function editCaption() {
  caption.value = item.value?.body ?? ''
  editing.value = true
}
</script>

<template>
  <section v-if="item" class="archive-review" aria-label="送审内容预览">
    <nav v-if="review.items.length > 1" class="review-items" aria-label="切换送审内容">
      <button v-for="entry in review.items" :key="entry.id" :disabled="editing || pending" type="button" :aria-pressed="entry.id === item.id" @click="selectedItemId = entry.id">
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
        <form v-if="editing" class="caption-editor" @submit.prevent="emit('saveCaption', item, caption)">
          <label for="review-caption">投稿简介</label>
          <Textarea id="review-caption" ref="captionInput" v-model="caption" autofocus :disabled="pending" required maxlength="120000" rows="12" />
          <p>保存后预览修改版，再确认送审。平台已有草稿需同步修改。</p>
          <div class="caption-actions">
            <Button type="button" variant="ghost" :disabled="pending" @click="editing = false">
              取消
            </Button>
            <Button type="submit" :disabled="pending || !caption.trim() || caption.trim() === item.body.trim()">
              <Save :size="15" />{{ pending ? '正在保存' : '保存并预览' }}
            </Button>
          </div>
        </form>
        <template v-else>
          <Button v-if="editable && item.platform" class="caption-edit-button" type="button" variant="outline" :disabled="pending" @click="editCaption">
            <Pencil :size="14" />编辑简介
          </Button>
          <div class="review-body">
            {{ item.body }}
          </div>
        </template>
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
.caption-edit-button { margin-bottom: 14px; }
.caption-editor { display: grid; gap: 10px; font-size: 13px; }
.caption-editor :deep(textarea) { min-height: 240px; font-size: 14px; line-height: 1.8; }
.caption-editor p { margin: 0; color: var(--ink-soft); font-size: 12px; line-height: 1.7; }
.caption-actions { display: flex; justify-content: flex-end; gap: 8px; }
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
