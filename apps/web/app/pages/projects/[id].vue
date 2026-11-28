<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { CAMPAIGN_STAGE_LABELS, getCampaignProjectId } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed, useFetch, useRoute, useSeoMeta } from '#imports'
import { Button } from '../../components/ui/button'
import StudioErrorPanel from '../../components/ui/StudioErrorPanel.vue'
import { findProjects } from '../../utils/project-selection'

const route = useRoute()
const query = computed(() => String(route.params.id ?? ''))
const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', { key: 'studio-project-workbench' })
const matches = computed(() => findProjects(data.value?.projects ?? [], query.value))
const project = computed(() => matches.value.length === 1 ? matches.value[0] : undefined)
const campaigns = computed(() => project.value
  ? (data.value?.campaigns ?? [])
      .filter(campaign => getCampaignProjectId(campaign) === project.value?.id)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  : [])

useSeoMeta({ title: () => `${project.value?.title ?? query.value} · 宣传企划` })
</script>

<template>
  <div class="project-page">
    <NuxtLink to="/" class="project-back">
      ← 创作控制台
    </NuxtLink>
    <header class="project-header">
      <div>
        <span class="utility-label">项目宣传企划</span>
        <h1>{{ project?.title ?? query }}</h1>
        <code v-if="project">{{ project.id }}</code>
        <p v-if="project?.canonicalUrl" class="project-description">
          {{ project.canonicalUrl }}
        </p>
      </div>
      <Button variant="outline" :disabled="status === 'pending'" @click="refresh()">
        刷新列表
      </Button>
    </header>

    <StudioErrorPanel
      v-if="error"
      title="无法读取项目"
      :error="error"
      back-to="/"
      back-label="返回创作控制台"
      @retry="refresh()"
    />
    <div v-else-if="!data" class="control-loading">
      <span />正在读取宣传企划…
    </div>
    <section v-else-if="matches.length > 1">
      <h2>找到多个同名项目</h2>
      <p class="project-description">
        请选择对应项目，后续可使用完整项目 ID 直接打开。
      </p>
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
      <p>请核对项目 ID、名称或别名。需要先在控制台创建或登记项目，才可关联宣传企划。</p>
      <NuxtLink to="/">
        返回创作控制台查看或登记项目
      </NuxtLink>
    </section>
    <section v-else>
      <h2>全部宣传企划 · {{ campaigns.length }}</h2>
      <p class="project-description">
        已登记企划按最近更新时间排列；点击可直接进入对应内容工作台。
      </p>
      <ul v-if="campaigns.length" class="project-list">
        <li v-for="campaign in campaigns" :key="campaign.id">
          <NuxtLink :to="`/campaigns/${encodeURIComponent(campaign.id)}`" class="campaign-link">
            <strong>{{ campaign.title }}</strong>
            <span class="campaign-stage">{{ CAMPAIGN_STAGE_LABELS[campaign.stage] }}</span>
          </NuxtLink>
          <p>{{ campaign.summary || campaign.promotionReason }}</p>
          <div class="campaign-links-row">
            <code>{{ campaign.id }}</code>
            <NuxtLink :to="{ path: '/', query: { campaign: campaign.id } }">
              在控制台打开 →
            </NuxtLink>
          </div>
        </li>
      </ul>
      <p v-else class="project-empty">
        该项目还没有宣传企划。
      </p>
    </section>
  </div>
</template>

<style scoped>
.project-page {
  display: grid;
  gap: 24px;
  max-width: 1000px;
  margin: 0 auto;
  padding: 20px 0 64px;
}

.project-back,
.project-list a,
.project-empty a {
  color: var(--interactive-strong);
  font-size: var(--text-sm);
}

.project-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.project-header h1 {
  margin: 10px 0;
  font-size: 2rem;
}

.project-page code {
  color: var(--ink-soft);
  font-size: var(--text-xs);
  overflow-wrap: anywhere;
}

.project-page h2 {
  font-size: 1.25rem;
}

.project-description,
.project-list p,
.project-empty {
  color: var(--ink-soft);
  font-size: var(--text-sm);
  line-height: 1.8;
}

.project-list {
  display: grid;
  gap: 12px;
  padding: 0;
  list-style: none;
}

.project-list li {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel-background);
  overflow-wrap: anywhere;
}

.campaign-link {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.campaign-links-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
}

.campaign-stage {
  padding: 3px 8px;
  border-radius: 6px;
  background: rgb(var(--interactive-rgb) / 0.12);
  color: var(--interactive-strong);
  font-size: var(--text-xs);
}

.project-empty {
  padding: 24px;
  border: 1px dashed var(--line);
  border-radius: 12px;
}
</style>
