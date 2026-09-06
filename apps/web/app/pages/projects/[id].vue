<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { CAMPAIGN_STAGE_LABELS, getCampaignProjectId } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed, shallowRef, useFetch, useRoute, useRuntimeConfig, useSeoMeta } from '#imports'
import { Button } from '../../components/ui/button'
import { findProjects } from '../../utils/project-selection'

const route = useRoute()
const query = computed(() => String(route.params.id ?? ''))
const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', { key: 'studio-project-workbench' })
const config = useRuntimeConfig()
const { data: localProjects, error: localError, refresh: refreshLocal } = await useFetch('/api/local-codex/projects', { immediate: config.public.studioLocalCodexEnabled })
const projects = computed(() => {
  const all = new Map((localProjects.value ?? []).map(project => [project.id, project]))
  return [...(data.value?.projects ?? []), ...[...all.values()].filter(project => !data.value?.projects.some(item => item.id === project.id))]
})
const matches = computed(() => findProjects(projects.value, query.value))
const project = computed(() => matches.value.length === 1 ? matches.value[0] : undefined)
const profile = computed(() => localProjects.value?.find(item => item.id === project.value?.id))
const failedIcon = shallowRef('')
const drafts = computed(() => (profile.value?.campaigns ?? []).filter(draft => !data.value?.campaigns.some(campaign => campaign.id === draft.id)))
async function refreshAll() {
  await Promise.all([refresh(), ...(config.public.studioLocalCodexEnabled ? [refreshLocal()] : [])])
}
const campaigns = computed(() => project.value
  ? (data.value?.campaigns ?? []).filter(campaign => getCampaignProjectId(campaign) === project.value?.id).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  : [])
useSeoMeta({ title: () => `${project.value?.title ?? query.value} · 宣传活动` })
</script>

<template>
  <main class="project-page">
    <NuxtLink to="/" class="project-back">
      ← 工作台
    </NuxtLink>
    <header class="project-header">
      <div>
        <img v-if="profile?.iconUrl && failedIcon !== profile.iconUrl" class="project-icon" :src="profile.iconUrl" :alt="`${project?.title} 图标`" referrerpolicy="no-referrer" @error="failedIcon = profile?.iconUrl ?? ''">
        <span class="utility-label">项目宣传活动</span>
        <h1>{{ project?.title ?? query }}</h1>
        <code v-if="project">{{ project.id }}</code>
        <p v-if="profile?.description" class="project-description">
          {{ profile.description }}
        </p>
        <a v-if="profile?.websiteUrl" :href="profile.websiteUrl" target="_blank" rel="noopener noreferrer">访问在线项目 ↗</a>
      </div>
      <Button variant="outline" :disabled="status === 'pending'" @click="refreshAll()">
        刷新列表
      </Button>
    </header>
    <p v-if="localError" role="alert">
      本地项目清单读取失败，请检查 projects/*.json 后刷新。{{ localError.message }}
    </p>
    <section v-if="error" role="alert" class="control-error">
      <h2>无法读取项目</h2>
      <p>{{ error.message }}</p>
      <Button variant="outline" @click="refresh()">
        重试
      </Button>
    </section>
    <p v-else-if="!data">
      正在读取宣传活动…
    </p>
    <section v-else-if="matches.length > 1">
      <h2>找到多个同名项目</h2>
      <p>请选择对应项目，后续可使用完整项目 ID 直接打开。</p>
      <ul class="project-list">
        <li v-for="match in matches" :key="match.id">
          <NuxtLink :to="`/projects/${encodeURIComponent(match.id)}`">
            {{ match.title }} · {{ match.id }}
          </NuxtLink>
          <p>{{ match.canonicalUrl }}</p>
        </li>
      </ul>
    </section>
    <section v-else-if="!project" class="project-empty">
      <h2>当前工作台尚未登记此项目</h2>
      <p>请核对项目 ID、名称或别名。Git 中的脚本草稿不会自动登记为宣传活动；本地会话与云端记录也相互独立。</p>
      <NuxtLink to="/">
        返回工作台查看或登记项目
      </NuxtLink>
    </section>
    <section v-else>
      <h2>全部宣传活动 · {{ campaigns.length + drafts.length }}</h2>
      <p class="project-description">
        已登记活动按最近更新时间排列；本地内容仓库中的活动另标为草稿。
      </p>
      <ul v-if="campaigns.length" class="project-list">
        <li v-for="campaign in campaigns" :key="campaign.id">
          <NuxtLink :to="{ path: '/', query: { campaign: campaign.id } }" class="campaign-link">
            <strong>{{ campaign.title }}</strong>
            <span class="campaign-stage">{{ CAMPAIGN_STAGE_LABELS[campaign.stage] }}</span>
          </NuxtLink>
          <p>{{ campaign.summary || campaign.promotionReason }}</p>
          <code>{{ campaign.id }}</code>
        </li>
      </ul>
      <ul v-if="drafts.length" class="project-list">
        <li v-for="draft in drafts" :key="draft.id">
          <NuxtLink :to="`/recordings/${encodeURIComponent(draft.id)}`" class="campaign-link">
            <strong>{{ draft.title }}</strong><span class="campaign-stage">本地草稿</span>
          </NuxtLink>
          <p>{{ draft.summary }}</p>
          <code>{{ draft.id }}</code>
          <p>尚未登记到当前控制库 · 查看提词 →</p>
        </li>
      </ul>
      <p v-if="!campaigns.length && !drafts.length" class="project-empty">
        该项目还没有宣传活动。
      </p>
    </section>
  </main>
</template>

<style scoped>
.project-page { display: grid; gap: 28px; max-width: 1000px; margin: 0 auto; padding: 28px 0 64px; }
.project-back { color: var(--interactive); font-size: 13px; }
.project-header { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.project-header h1 { margin: 10px 0; font-size: 32px; }
.project-icon { width: 64px; height: 64px; object-fit: contain; border-radius: 12px; margin-bottom: 14px; }
.project-page code { color: var(--ink-soft); font-size: 12px; overflow-wrap: anywhere; }
.project-page h2 { font-size: 20px; }
.project-description, .project-list p, .project-empty { color: var(--ink-soft); line-height: 1.8; }
.project-list { display: grid; gap: 12px; padding: 0; list-style: none; }
.project-list li { padding: 20px; border: 1px solid var(--line); border-radius: 12px; background: var(--panel-background); overflow-wrap: anywhere; }
.project-list a { color: var(--interactive); }
.campaign-link { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; }
.campaign-stage { padding: 3px 8px; border-radius: 6px; background: rgb(var(--interactive-rgb) / .08); font-size: 12px; }
.project-empty { padding: 24px; border: 1px dashed var(--line); border-radius: 12px; }
</style>
