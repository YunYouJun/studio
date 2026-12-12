---
title: 作品展示
description: 预览 YunYouJun Studio 公开作品，或在 Google Drive 中观看。
---

<script setup lang="ts">
import { ref } from 'vue'
import assets from './showcase-assets.json'

interface ShowcaseAsset {
  assetId: string
  sha256: string
  title: string
  description?: string
}

const entries: ShowcaseAsset[] = assets
const activePreview = ref<string | null>(null)

for (const entry of entries) {
  if (!/^[\w-]+$/u.test(entry.assetId) || !/^[a-f0-9]{64}$/u.test(entry.sha256) || !entry.title.trim())
    throw new Error('Invalid public Studio showcase entry')
}

function togglePreview(assetId: string): void {
  activePreview.value = activePreview.value === assetId ? null : assetId
}
</script>

# 作品展示

<p v-if="!entries.length">暂无公开作品。</p>
<template v-else>
  <p>点击「预览视频」加载播放器。预览无法播放时，可在 Google Drive 打开原视频。</p>
  <ul>
    <li v-for="entry in entries" :key="entry.assetId">
      <strong>{{ entry.title }}</strong>
      <p v-if="entry.description">{{ entry.description }}</p>
      <div :class="$style.actions">
        <button
          type="button"
          :class="$style.toggle"
          :aria-expanded="activePreview === entry.assetId"
          :aria-controls="`drive-preview-${entry.assetId}`"
          @click="togglePreview(entry.assetId)"
        >
          {{ activePreview === entry.assetId ? '收起预览' : '预览视频' }}
        </button>
        <a :href="`https://drive.google.com/file/d/${entry.assetId}/view`" target="_blank" rel="noopener noreferrer">
          在 Google Drive 打开
        </a>
      </div>
      <div :id="`drive-preview-${entry.assetId}`">
        <iframe
          v-if="activePreview === entry.assetId"
          :class="$style.player"
          :src="`https://drive.google.com/file/d/${entry.assetId}/preview`"
          :title="`${entry.title}的 Google Drive 视频预览`"
          referrerpolicy="no-referrer"
          allowfullscreen
        />
      </div>
    </li>
  </ul>
</template>

<style module>
.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-block: 6px 12px;
}

.toggle {
  padding: 4px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background: var(--vp-c-default-soft);
}

.player {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  margin-block: 8px 16px;
  border: 0;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}
</style>
