<script setup lang="ts">
import type { RecordingEntry } from '../../../shared/recording-entry-types'
import { ArrowUpRight, FileText } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import { NuxtLink } from '#components'

const props = defineProps<{ entries: RecordingEntry[], loading: boolean }>()
const search = shallowRef('')
const matches = computed(() => {
  const query = search.value.trim().toLowerCase()
  return props.entries.filter(entry => `${entry.title} ${entry.description} ${entry.id}`.toLowerCase().includes(query))
})
</script>

<template>
  <section class="recording-sources" aria-labelledby="recording-sources-title">
    <div class="source-heading">
      <div>
        <h2 id="recording-sources-title">
          这次读哪一份？
        </h2><p>先选稿件，再检查设备；打开页面不会自动开启麦克风。</p>
      </div>
      <input v-model="search" class="source-search" type="search" aria-label="搜索录音稿件" placeholder="搜索标题或项目">
    </div>
    <p v-if="loading && !entries.length" role="status">
      正在读取录音稿件…
    </p>
    <div v-else-if="matches.length" class="source-grid">
      <NuxtLink v-for="entry in matches" :key="`${entry.kind}:${entry.id}`" :to="entry.href" class="source-card">
        <div class="source-card-top">
          <FileText :size="18" /><span class="source-label" :data-kind="entry.kind">{{ entry.sourceLabel }}</span><ArrowUpRight :size="17" />
        </div>
        <h3>{{ entry.title }}</h3>
        <p>{{ entry.description }}</p>
        <span class="source-open">{{ entry.kind === 'campaign' ? '核对制作稿并录音' : '打开稿件试录' }} →</span>
      </NuxtLink>
    </div>
    <p v-else class="source-empty">
      {{ entries.length ? '没有匹配的稿件，试试其他关键词。' : '还没有可读取的录音稿。请先在本期准备制作稿，或导出飞书试读稿。' }}
    </p>
  </section>
</template>

<style scoped>
.recording-sources { display: grid; gap: 20px; }
.source-heading { display: flex; align-items: center; justify-content: space-between; gap: 24px; flex-wrap: wrap; }
.source-heading h2 { margin: 0 0 8px; font-size: 21px; }
.source-heading p, .source-card p, .source-empty { margin: 0; color: var(--ylf-c-text-2); font-size: 13px; line-height: 1.8; }
.source-search { width: min(100%, 300px); padding: 10px 14px; border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius); background: var(--ylf-c-surface); color: var(--ylf-c-text); font: inherit; font-size: 13px; }
.source-search:focus-visible { outline: 2px solid var(--ylf-c-brand); outline-offset: 2px; }
.source-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 16px; }
.source-card { display: flex; flex-direction: column; gap: 16px; border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius-lg); background: var(--ylf-c-surface); padding: 22px; color: var(--ylf-c-text); text-decoration: none; overflow-wrap: anywhere; }
.source-card:hover { border-color: var(--ylf-c-brand); }
.source-card:focus-visible { outline: 2px solid var(--ylf-c-brand); outline-offset: 3px; }
.source-card h3 { margin: 0; font-size: 18px; line-height: 1.5; }
.source-card-top { display: flex; align-items: center; gap: 9px; color: var(--ylf-c-text-3); }
.source-card-top > svg:last-child { margin-left: auto; }
.source-label { font-size: 11px; }
.source-label[data-kind='campaign'] { color: var(--ylf-c-brand); }
.source-open { margin-top: auto; padding-top: 8px; font-size: 13px; color: var(--ylf-c-brand); }
.source-empty { padding: 24px; border: 1px dashed var(--ylf-c-border); border-radius: var(--ylf-radius); }
</style>
