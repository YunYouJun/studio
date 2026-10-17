<script setup lang="ts">
import type { TeleprompterExport } from '../../shared/teleprompter-types'
import { computed, onMounted, shallowRef } from 'vue'
import TeleprompterWorkspace from '../../app/components/recordings/TeleprompterWorkspace.vue'

const data = shallowRef<TeleprompterExport>()
const error = shallowRef('')
const source = computed(() => ({
  label: `飞书主稿 ${data.value?.sourceRevision ?? ''} · 试读版`,
  revision: data.value?.sourceRevision ?? 0,
  contentHash: data.value ? `${data.value.counts.author.spokenSha256}:${data.value.counts.xiaoyun.spokenSha256}` : '',
  sourceUrl: data.value?.sourceUrl,
}))
onMounted(async () => {
  try {
    const response = await fetch('./teleprompter-data.json', { cache: 'no-store' })
    if (!response.ok)
      throw new Error(`HTTP ${response.status}`)
    data.value = await response.json()
  }
  catch { error.value = '无法读取提词正文，请确认 teleprompter-data.json 与此页一起导出。' }
})
</script>

<template>
  <main class="standalone-prompter">
    <TeleprompterWorkspace v-if="data" :segments="data.segments" :source="source" />
    <p v-else role="status">
      {{ error || '正在读取提词正文…' }}
    </p>
    <footer v-if="data" class="standalone-footer">
      <span>只读试读稿 · 文案以飞书主稿为准</span><a :href="data.sourceUrl" target="_blank" rel="noreferrer">核对飞书主稿 ↗</a>
    </footer>
  </main>
</template>
