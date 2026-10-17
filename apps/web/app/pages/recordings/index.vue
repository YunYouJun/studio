<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import type { LocalRecordingExports } from '../../../shared/local-recording-types'
import type { RecordingEntry } from '../../../shared/recording-entry-types'
import { RefreshCw } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import { computed } from 'vue'
import { useFetch, useRuntimeConfig, useSeoMeta } from '#imports'
import RecordingSourcePicker from '../../components/recordings/RecordingSourcePicker.vue'
import RecordingStartGuide from '../../components/recordings/RecordingStartGuide.vue'

const config = useRuntimeConfig()
const local = config.public.studioLocalCodexEnabled
const { data: workbench, error, status, refresh } = await useFetch<WorkbenchSnapshot>('/api/workbench', { server: false, lazy: true, timeout: 20_000, key: 'studio-recording-workbench' })
const { data: projects, error: projectsError, status: projectsStatus, refresh: refreshProjects } = await useFetch('/api/local-codex/projects', { server: false, immediate: local, timeout: 20_000 })
const { data: exports, error: exportsError, status: exportsStatus, refresh: refreshExports } = await useFetch<LocalRecordingExports>('/api/local-codex/recordings', { server: false, immediate: local, timeout: 20_000 })
// Client-only requests are idle during SSR; keep the first render in the same loading state.
const loading = computed(() => [status.value, ...(local ? [projectsStatus.value, exportsStatus.value] : [])].some(state => state === 'idle' || state === 'pending'))
const entries = computed<RecordingEntry[]>(() => {
  const campaigns = workbench.value?.campaigns ?? []
  const records: RecordingEntry[] = campaigns.filter(item => item.content?.script.markdown.trim()).map(item => ({
    id: item.id,
    title: item.title,
    description: item.summary || '核对当前采用稿后开始录音。',
    sourceLabel: `制作稿 · 版本 ${item.content!.script.sourceRevision}`,
    kind: 'campaign',
    updatedAt: item.updatedAt,
    href: `/campaigns/${encodeURIComponent(item.id)}?tab=recording-script`,
  }))
  const known = new Set(records.map(item => item.id))
  for (const project of local ? projects.value ?? [] : []) {
    for (const draft of project.campaigns) {
      if (known.has(draft.id))
        continue
      known.add(draft.id)
      records.push({ id: draft.id, title: draft.title, description: `${project.title} · ${draft.summary || '本地工作区稿件，录制前核对正文。'}`, sourceLabel: '本地草稿', kind: 'draft', updatedAt: '', href: `/recordings/${encodeURIComponent(draft.id)}` })
    }
  }
  for (const item of local ? exports.value?.exports ?? [] : []) {
    records.push({
      id: item.id,
      title: item.label,
      description: `作者 ${item.counts.author} 段 · 小云 ${item.counts.xiaoyun} 段${item.counts.candidates ? ` · ${item.counts.candidates} 个候选段` : ''}。以飞书主稿为准。`,
      sourceLabel: `飞书试读 · 版本 ${item.sourceRevision}`,
      kind: 'readthrough',
      updatedAt: item.updatedAt,
      href: `/recordings/readthrough/${encodeURIComponent(item.id)}`,
    })
  }
  return records.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
})
async function refreshAll(): Promise<void> {
  await Promise.all([refresh(), ...(local ? [refreshProjects(), refreshExports()] : [])])
}
useSeoMeta({ title: '录音工作台' })
</script>

<template>
  <main class="recording-start">
    <header class="recording-start-header">
      <div><span class="recording-eyebrow">STUDIO / RECORDING</span><h1>准备好，把故事讲出来。</h1><p>选好稿件，听一遍自己的声音，再开始正式录制。</p></div>
      <YlfButton variant="secondary" :disabled="loading" @click="refreshAll">
        <RefreshCw :size="15" />刷新稿件
      </YlfButton>
    </header>
    <RecordingStartGuide />
    <div v-if="error || projectsError || exportsError" class="recording-source-errors" role="alert">
      <p v-if="error">
        企划列表读取失败，可刷新重试；已读取的其他稿件仍可打开。
      </p>
      <p v-if="projectsError">
        本地项目清单读取失败，请检查清单后刷新。
      </p>
      <p v-if="exportsError">
        飞书试读导出读取失败，请检查导出文件后刷新。
      </p>
    </div>
    <div v-if="exports?.warnings.length" class="recording-source-errors" role="status">
      <p v-for="(warning, index) in exports.warnings" :key="index">
        {{ warning.id ? `${warning.id}：` : '' }}{{ warning.message }}
      </p>
    </div>
    <RecordingSourcePicker :entries="entries" :loading="loading" />
    <p class="recording-storage-note">
      {{ local ? '本地录制先下载音频和来源记录；使用已配置 Drive 的正式企划归档。' : '正式企划可直接归档到本期，保留录制时的稿件来源。' }}
      缓存仅保存在当前浏览器和地址；换端口、换浏览器或从旧独立页面进入时，原录音仍在原来的地址，请先下载。
    </p>
  </main>
</template>

<style scoped>
.recording-start { max-width: 1240px; margin: 0 auto; padding: 32px 0 64px; display: grid; gap: 32px; color: var(--ylf-c-text); }
.recording-start-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; flex-wrap: wrap; }
.recording-eyebrow { font-size: 11px; letter-spacing: .12em; color: var(--ylf-c-brand); }
.recording-start-header h1 { font-size: clamp(26px, 3.5vw, 40px); letter-spacing: -.035em; line-height: 1.3; margin: 12px 0; }
.recording-start-header p, .recording-storage-note { font-size: 13px; line-height: 1.8; color: var(--ylf-c-text-2); margin: 0; }
.recording-source-errors { padding: 16px; border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius); font-size: 13px; line-height: 1.8; }
.recording-source-errors p { margin: 4px 0; }
.recording-storage-note { border-top: 1px solid var(--ylf-c-border); padding-top: 20px; }
</style>
