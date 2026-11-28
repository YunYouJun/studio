<script setup lang="ts">
import type { Campaign, StudioProject } from '@yunyoujun/studio-core'
import { getCampaignProjectId } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed } from '#imports'

const props = defineProps<{ projects: StudioProject[], campaigns: Campaign[] }>()
const projects = computed(() => props.projects.map(project => ({
  ...project,
  campaigns: props.campaigns.filter(campaign => getCampaignProjectId(campaign) === project.id),
})))
</script>

<template>
  <section v-if="projects.length" class="project-overview" aria-label="按项目查看宣传企划">
    <header class="overview-header">
      <div>
        <h2>项目与宣传企划</h2>
        <p>从项目查看全部宣传企划。</p>
      </div>
    </header>
    <div class="overview-grid">
      <article v-for="project in projects" :key="project.id" class="overview-card ui-panel">
        <NuxtLink :to="`/projects/${encodeURIComponent(project.id)}`" class="overview-title">
          <strong>{{ project.title }}</strong>
          <span>{{ project.campaigns.length }} 个企划 →</span>
        </NuxtLink>
        <p>{{ project.canonicalUrl }}</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.project-overview {
  margin-top: 16px;
}

.overview-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.overview-header h2 {
  margin: 0;
  font-size: var(--text-base);
}

.overview-header p,
.overview-card p {
  margin: 4px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-sm);
  line-height: 1.7;
}

.overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 12px;
}

.overview-card {
  padding: var(--space-4);
  overflow-wrap: anywhere;
}

.overview-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  color: var(--ink);
}

.overview-title strong {
  font-size: var(--text-base);
}

.overview-title span {
  margin-left: auto;
  font-size: var(--text-xs);
  color: var(--interactive-strong);
}
</style>
