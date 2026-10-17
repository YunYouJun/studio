<script setup lang="ts">
import type { TeleprompterExport } from '../../../../shared/teleprompter-types'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import { computed, shallowRef } from 'vue'
import { NuxtLink } from '#components'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useFetch, useRoute, useRuntimeConfig, useSeoMeta } from '#imports'
import TeleprompterWorkspace from '../../../components/recordings/TeleprompterWorkspace.vue'

const route = useRoute()
const runtime = useRuntimeConfig()
const endpoint = computed(() => `/api/local-codex/recordings/${encodeURIComponent(String(route.params.id))}`)
const { data, error, status, refresh } = await useFetch<TeleprompterExport>(endpoint)
const pending = shallowRef(false)
const source = computed(() => ({
  label: `飞书主稿 ${data.value?.sourceRevision ?? ''} · 试读版`,
  revision: data.value?.sourceRevision ?? 0,
  contentHash: data.value ? `${data.value.counts.author.spokenSha256}:${data.value.counts.xiaoyun.spokenSha256}` : '',
  sourceUrl: data.value?.sourceUrl,
}))
function canLeave(): boolean {
  // eslint-disable-next-line no-alert
  return !pending.value || window.confirm('还有正在录制、未缓存或正在处理的录音，请先保存原件并等待处理完成。确定离开？')
}
onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate((to, from) => to.path === from.path || canLeave())
useSeoMeta({ title: '飞书试读录音' })
</script>

<template>
  <main class="readthrough-page">
    <header class="readthrough-header">
      <nav class="readthrough-crumbs" aria-label="当前位置">
        <NuxtLink to="/recordings">
          录音工作台
        </NuxtLink><span aria-hidden="true">/</span><h1>飞书试读录音</h1>
      </nav>
      <p>读取已导出的稿件；更新文字请回飞书主稿，重新导出后再刷新。</p>
      <YlfButton variant="secondary" size="sm" :disabled="pending || status === 'pending'" @click="refresh()">
        {{ status === 'pending' ? '正在读取…' : '重新读取导出' }}
      </YlfButton>
    </header>
    <div v-if="error" class="readthrough-error" role="alert">
      无法读取这份本机试读稿，请返回录音工作台刷新列表。{{ error.statusCode === 404 ? '该导出不存在，或当前不是本机录制会话。' : '' }}
    </div>
    <TeleprompterWorkspace v-if="data" :segments="data.segments" :source="source" :denoise-enabled="runtime.public.studioLocalCodexEnabled" @pending-change="pending = $event" />
    <p v-else-if="status === 'pending'" role="status">
      正在读取试读稿…
    </p>
    <footer v-if="data" class="readthrough-footer">
      <span>试读版 · 录完下载音频与来源记录；正式归档前需核对制作稿采用版本。</span>
      <a :href="data.sourceUrl" target="_blank" rel="noreferrer">核对飞书主稿 ↗</a>
    </footer>
  </main>
</template>

<style scoped>
.readthrough-page { max-width: 1440px; margin: 0 auto; padding: 20px 0 64px; }
/* The workspace below carries the main heading and actions; keep page chrome to one row. */
.readthrough-header { display: flex; align-items: center; gap: 8px 20px; flex-wrap: wrap; margin-bottom: 14px; }
.readthrough-crumbs { display: flex; align-items: baseline; gap: 8px; font-size: 13px; }
.readthrough-crumbs span { color: var(--ylf-c-text-3); }
.readthrough-header h1 { margin: 0; font-size: 13px; font-weight: 600; }
.readthrough-header a, .readthrough-footer a { color: var(--ylf-c-brand); font-size: 13px; }
.readthrough-header p, .readthrough-footer { color: var(--ylf-c-text-2); font-size: 12px; line-height: 1.8; }
.readthrough-header p { margin: 0 auto 0 0; color: var(--ylf-c-text-3); }
.readthrough-footer { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-top: 18px; }
.readthrough-error { padding: 20px; font-size: 13px; color: var(--ylf-status-danger-text); }
</style>
