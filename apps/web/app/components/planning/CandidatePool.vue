<script setup lang="ts">
import type { Campaign, ContentSeries, StudioProject } from '@yunyoujun/studio-core'
import { Inbox } from '@lucide/vue'
import { computed } from '#imports'
import PlanningCampaignCard from './PlanningCampaignCard.vue'

interface Props {
  busy?: boolean
  campaigns: Campaign[]
  projects: StudioProject[]
  seriesOptions: ContentSeries[]
}

interface Emits {
  (event: 'archive', campaign: Campaign): void
  (event: 'edit', campaign: Campaign): void
  (event: 'enqueue', campaign: Campaign): void
  (event: 'start', campaign: Campaign): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const projectsById = computed(() => new Map(props.projects.map(project => [project.id, project])))
const seriesById = computed(() => new Map(props.seriesOptions.map(series => [series.id, series])))

function handleDragStart(event: DragEvent, campaignId: string): void {
  event.dataTransfer?.setData('application/x-studio-campaign', campaignId)
  event.dataTransfer?.setData('text/plain', campaignId)
  if (event.dataTransfer)
    event.dataTransfer.effectAllowed = 'move'
}
</script>

<template>
  <section class="planning-column">
    <header class="planning-column-head">
      <div><span class="utility-label">候选想法</span><h2>候选池</h2></div>
      <strong>{{ String(props.campaigns.length).padStart(2, '0') }}</strong>
    </header>
    <div v-if="props.campaigns.length" class="planning-card-list">
      <PlanningCampaignCard
        v-for="campaign in props.campaigns"
        :key="campaign.id"
        :busy="props.busy"
        :campaign="campaign"
        draggable
        mode="candidate"
        :project="projectsById.get(campaign.projectId ?? '')"
        :series="seriesById.get(campaign.series?.seriesId ?? '')"
        @archive="emit('archive', campaign)"
        @drag-start="event => handleDragStart(event, campaign.id)"
        @edit="emit('edit', campaign)"
        @enqueue="emit('enqueue', campaign)"
        @start="emit('start', campaign)"
      />
    </div>
    <div v-else class="planning-column-empty">
      <Inbox :size="22" />
      <p>还没有符合当前筛选条件的候选企划。</p>
    </div>
  </section>
</template>

<style scoped>
.planning-column {
  min-width: 0;
}

.planning-column-head {
  display: flex;
  min-height: 62px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 10px;
  padding: 0 4px;
}

.planning-column-head h2,
.planning-column-empty p {
  margin: 0;
}

.planning-column-head h2 {
  margin-top: 5px;
  font-size: 0.95rem;
}

.planning-column-head strong {
  color: var(--draft);
  font-family: var(--font-mono);
  font-size: var(--text-base);
}

.planning-card-list {
  display: grid;
  gap: 10px;
}

.planning-column-empty {
  display: flex;
  min-height: 150px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  border: 1px dashed var(--line-strong);
  border-radius: 7px;
  color: var(--ink-faint);
  background: rgb(var(--draft-rgb) / 0.025);
}

.planning-column-empty p {
  font-size: var(--text-sm);
}
</style>
