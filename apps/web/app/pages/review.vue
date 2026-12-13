<script setup lang="ts">
import type { AgentProject } from '../../shared/agent'
import { ArrowUpRight, Clapperboard, RefreshCw } from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, navigateTo, shallowRef, useFetch, useRoute, useRuntimeConfig, useSeoMeta } from '#imports'
import AgentActivity from '../components/review/AgentActivity.vue'
import ReviewPlayer from '../components/review/ReviewPlayer.vue'
import { Button } from '../components/ui/button'

useSeoMeta({ title: '审片与调用轨迹' })
const route = useRoute()
const runtime = useRuntimeConfig()
const revision = shallowRef(0)
const { data, error, refresh, status } = await useFetch<{ projects: AgentProject[] }>('/api/agent/projects', {
  server: false,
  key: 'agent-projects',
})
const projects = computed(() => data.value?.projects ?? [])
const current = computed(() => route.query.project
  ? projects.value.find(p => p.projectId === route.query.project)
  : projects.value[0])
function selectProject(event: Event) {
  const project = (event.target as HTMLSelectElement).value
  void navigateTo({ path: '/review', query: { project } })
}
async function reload() {
  await refresh()
  revision.value++
}
</script>

<template>
  <div class="review-page page-stack">
    <header>
      <h1><Clapperboard :size="22" />审片台</h1>
      <select v-if="projects.length" class="ui-select focus-ring" aria-label="选择审片项目" :value="current?.projectId ?? ''" @change="selectProject">
        <option v-if="!current" disabled value="">
          选择项目
        </option>
        <option v-for="item in projects" :key="item.projectId" :value="item.projectId">
          {{ item.projectId }} · {{ item.version || '暂无定稿' }}
        </option>
      </select>
      <Button size="icon" variant="ghost" aria-label="刷新项目与定稿" :disabled="status === 'pending' || status === 'idle'" @click="reload">
        <RefreshCw :size="15" />
      </Button>
      <div class="actions">
        <NuxtLink to="/">创作控制台</NuxtLink>
        <NuxtLink v-if="current?.version" :to="{ path: '/tools', query: { project: current.projectId }, hash: '#drive-releases' }">Drive 同步</NuxtLink>
        <Button v-if="current && runtime.public.studioLocalCodexEnabled" as-child size="sm" variant="outline">
          <NuxtLink :to="{ path: '/', query: { campaign: current.campaignId, tab: 'codex' } }">交给 Codex <ArrowUpRight :size="14" /></NuxtLink>
        </Button>
      </div>
    </header>
    <div class="review-layout">
      <div class="viewer">
        <template v-if="current && !error">
          <div class="heading">
            <span v-if="current.version">{{ current.version }}</span>
            <h2>{{ current.title }}</h2>
          </div>
          <ReviewPlayer v-if="current.version" :key="`${current.projectId}-${revision}-${route.fullPath}`" :project="current" />
          <div v-else class="empty">
            <Clapperboard :size="36" />
            <strong>这个项目还没有本地定稿</strong>
            <p>可以先查看调用轨迹，或进入内容工作台查看制作稿。</p>
            <NuxtLink :to="`/campaigns/${current.campaignId}`">查看制作稿 →</NuxtLink>
          </div>
        </template>
        <div v-else class="empty" role="status">
          <span v-if="error">无法读取本机项目，请确认已启动本地 Studio。</span>
          <span v-else-if="status === 'pending' || status === 'idle'">正在读取项目…</span>
          <span v-else>{{ projects.length ? '找不到链接对应的项目，请重新选择。' : '当前还没有可审阅的项目。' }}</span>
        </div>
      </div>
      <AgentActivity :key="current?.projectId" :project-id="current?.projectId" />
    </div>
  </div>
</template>

<style scoped>
.review-page { display: grid; gap: 20px; --viewer-height: clamp(360px, 56vh, 820px); }
header, h1, .actions, .heading { display: flex; align-items: center; gap: 12px; }
header { flex-wrap: wrap; }
h1 { font-size: 1.18rem; font-weight: 650; margin: 0; }
select.ui-select { font: var(--text-sm) var(--font-mono); width: min(290px, 100%); }
.actions { margin-left: auto; gap: 18px; font-size: var(--text-sm); }
.actions > a:not([data-slot]) { color: var(--ink-soft); }
.actions a:hover, .empty a, h1 :deep(svg) { color: var(--interactive); }
.review-layout { display: grid; grid-template-columns: minmax(0, 1fr) clamp(360px, 32%, 490px); align-items: start; gap: 20px; }
.viewer { display: grid; gap: 14px; align-content: start; min-width: 0; }
.heading { min-height: 38px; }
.heading span { padding: 4px 8px; font: 600 var(--text-sm) var(--font-mono); background: var(--selection-background); color: var(--interactive); border-radius: var(--radius-sm); }
h2 { font-size: clamp(1rem, 1.35vw, 1.35rem); margin: 0; line-height: 1.45; text-wrap: pretty; }
.empty { min-height: var(--viewer-height); display: grid; gap: 12px; justify-items: center; align-content: center; padding: 24px; text-align: center; color: var(--ink-soft); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-panel); font-size: var(--text-sm); }
.empty strong { color: var(--ink); font-size: 1rem; }
@media (max-width: 950px) {
  .review-layout { grid-template-columns: minmax(0, 1fr); }
  .actions { margin-left: 0; }
  .review-page { --viewer-height: clamp(260px, 53vh, 580px); }
}
@media (max-width: 590px) {
  select.ui-select { width: 0; flex: 1; min-width: 0; }
  .actions { width: 100%; justify-content: space-between; gap: 6px; }
}
</style>
