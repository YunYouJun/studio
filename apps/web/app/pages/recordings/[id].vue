<script setup lang="ts">
import type { CampaignContentDocument } from '@yunyoujun/studio-core'
import { ArrowLeft, RefreshCw } from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, useFetch, useRoute, useSeoMeta } from '#imports'
import RecordingScriptPreview from '../../components/recordings/RecordingScriptPreview.vue'
import { Button } from '../../components/ui/button'

const route = useRoute()
const endpoint = computed(() => `/api/local-codex/scripts/${encodeURIComponent(String(route.params.id))}`)
const { data, error, refresh, status } = await useFetch<CampaignContentDocument>(endpoint)
useSeoMeta({ title: '真人提词 · 本地草稿' })
</script>

<template>
  <main class="recording-page">
    <nav class="recording-nav">
      <NuxtLink to="/" class="recording-back">
        <ArrowLeft :size="14" />工作台
      </NuxtLink><span>录音准备</span>
    </nav>
    <header class="recording-page-head">
      <div>
        <h1 class="recording-page-title">
          真人提词
        </h1><p class="recording-page-subtitle">
          打开手机录音，按自己的节奏讲。
        </p>
      </div><Button variant="outline" size="sm" :disabled="status === 'pending'" @click="refresh()">
        <RefreshCw :size="14" />{{ status === 'pending' ? '正在读取…' : '刷新文案' }}
      </Button>
    </header>
    <div class="recording-draft-notice">
      <span class="draft-label">本地草稿</span><span>尚未同步到企划，录制前请核对正文。</span>
    </div>
    <p v-if="error" role="alert">
      无法读取本地文案：{{ error.message }}
    </p>
    <RecordingScriptPreview v-else-if="data" :key="data.contentHash" :document="data" :draft="true" />
  </main>
</template>

<style scoped>
.recording-page { width: min(960px, 100%); margin: 0 auto; padding: 28px 0 64px; }
.recording-nav { display: flex; align-items: center; gap: 20px; font-size: 12px; color: var(--ink-soft); }
.recording-back { display: inline-flex; align-items: center; gap: 7px; color: var(--interactive); }
.recording-page-head { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin: 28px 0 22px; }
.recording-page-title { font-size: 28px; letter-spacing: -.03em; margin: 0; }
.recording-page-subtitle { color: var(--ink-soft); font-size: 14px; margin: 10px 0 0; }
.recording-draft-notice { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; color: var(--ink-soft); font-size: 12px; }
.draft-label { border: 1px solid rgb(var(--warning-rgb) / .25); border-radius: 5px; padding: 4px 7px; color: var(--warning); background: rgb(var(--warning-rgb) / .06); }
</style>
