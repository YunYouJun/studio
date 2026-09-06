<script setup lang="ts">
import type { Campaign, StudioProject } from '@yunyoujun/studio-core'
import { getCampaignProjectId } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed, shallowRef, useFetch, useRuntimeConfig } from '#imports'
import { Button } from '../ui/button'

const props = defineProps<{ projects: StudioProject[], campaigns: Campaign[] }>()
const config = useRuntimeConfig()
const { data, error, refresh, status } = await useFetch('/api/local-codex/projects', {
  key: 'studio-local-projects',
  immediate: config.public.studioLocalCodexEnabled,
})
const failedIcons = shallowRef<string[]>([])
const projects = computed(() => {
  const merged = new Map(props.projects.map(project => [project.id, project]))
  for (const project of data.value ?? []) {
    if (!merged.has(project.id))
      merged.set(project.id, project)
  }
  return [...merged.values()].map((project) => {
    const profile = data.value?.find(item => item.id === project.id)
    const campaigns = props.campaigns.filter(campaign => getCampaignProjectId(campaign) === project.id)
    const drafts = profile?.campaigns.filter(draft => !props.campaigns.some(campaign => campaign.id === draft.id)) ?? []
    return { ...project, profile, campaigns, drafts }
  })
})
</script>

<template>
  <section v-if="projects.length || error" class="project-overview" aria-label="项目与宣传活动">
    <header class="overview-header">
      <div>
        <h2>项目与宣传活动</h2>
        <p>从项目进入活动列表，或继续阅读本地草稿。</p>
      </div>
      <Button v-if="config.public.studioLocalCodexEnabled" variant="outline" size="sm" :disabled="status === 'pending'" @click="refresh()">
        刷新本地项目
      </Button>
    </header>
    <p v-if="error" role="alert">
      本地项目清单读取失败：{{ error.message }}
    </p>
    <div class="overview-grid">
      <article v-for="project in projects" :key="project.id" class="overview-card">
        <NuxtLink :to="`/projects/${encodeURIComponent(project.id)}`" class="overview-title">
          <img v-if="project.profile?.iconUrl && !failedIcons.includes(project.id)" :src="project.profile.iconUrl" alt="" referrerpolicy="no-referrer" @error="failedIcons = [...failedIcons, project.id]">
          <strong>{{ project.title }}</strong>
          <span>{{ project.campaigns.length + project.drafts.length }} 个活动 →</span>
        </NuxtLink>
        <p>{{ project.profile?.description || project.canonicalUrl }}</p>
        <ul v-if="project.drafts.length">
          <li v-for="draft in project.drafts" :key="draft.id">
            <NuxtLink :to="`/recordings/${encodeURIComponent(draft.id)}`">
              {{ draft.title }}
            </NuxtLink>
            <span class="draft-tag">本地草稿 · 提词</span>
          </li>
        </ul>
      </article>
    </div>
  </section>
</template>

<style scoped>
.project-overview { margin: 24px 0; }
.overview-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
.overview-header h2 { margin: 0; font-size: 20px; }
.overview-header p, .overview-card p { color: var(--ink-soft); font-size: 13px; line-height: 1.8; }
.overview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 16px; }
.overview-card { border: 1px solid var(--line); border-radius: 14px; padding: 22px; background: var(--panel-background); overflow-wrap: anywhere; }
.overview-title { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; color: var(--ink); }
.overview-title img { width: 40px; height: 40px; border-radius: 8px; object-fit: contain; }
.overview-title strong { font-size: 20px; }
.overview-title span { margin-left: auto; font-size: 12px; color: var(--interactive); }
.overview-card ul { display: grid; gap: 12px; padding: 16px 0 0; margin: 16px 0 0; border-top: 1px solid var(--line); list-style: none; }
.overview-card li { display: grid; gap: 8px; font-size: 14px; line-height: 1.7; }
.overview-card li a { color: var(--interactive); }
.draft-tag { color: var(--ink-soft); font-size: 11px; }
</style>
