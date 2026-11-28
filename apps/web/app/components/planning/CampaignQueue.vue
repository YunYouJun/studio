<script setup lang="ts">
import type { Campaign, ContentSeries, StudioProject } from '@yunyoujun/studio-core'
import { ListEnd, TriangleAlert } from '@lucide/vue'
import { CAMPAIGN_PLANNING_QUEUE_SOFT_LIMIT } from '@yunyoujun/studio-core'
import { computed } from '#imports'
import PlanningCampaignCard from './PlanningCampaignCard.vue'

interface MovePayload {
  beforeCampaignId?: string
  campaignId: string
}

interface Props {
  busy?: boolean
  campaigns: Campaign[]
  projects: StudioProject[]
  seriesOptions: ContentSeries[]
}

interface Emits {
  (event: 'archive', campaign: Campaign): void
  (event: 'edit', campaign: Campaign): void
  (event: 'move', payload: MovePayload): void
  (event: 'start', campaign: Campaign): void
  (event: 'withdraw', campaign: Campaign): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const projectsById = computed(() => new Map(props.projects.map(project => [project.id, project])))
const seriesById = computed(() => new Map(props.seriesOptions.map(series => [series.id, series])))
const overLimit = computed(() => props.campaigns.length > CAMPAIGN_PLANNING_QUEUE_SOFT_LIMIT)

function getDraggedCampaignId(event: DragEvent): string {
  return event.dataTransfer?.getData('application/x-studio-campaign')
    || event.dataTransfer?.getData('text/plain')
    || ''
}

function handleDragStart(event: DragEvent, campaignId: string): void {
  event.dataTransfer?.setData('application/x-studio-campaign', campaignId)
  event.dataTransfer?.setData('text/plain', campaignId)
  if (event.dataTransfer)
    event.dataTransfer.effectAllowed = 'move'
}

function handleDrop(event: DragEvent, beforeCampaignId?: string): void {
  event.preventDefault()
  event.stopPropagation()
  const campaignId = getDraggedCampaignId(event)
  if (!campaignId || campaignId === beforeCampaignId)
    return
  emit('move', { ...(beforeCampaignId ? { beforeCampaignId } : {}), campaignId })
}

function moveUp(index: number): void {
  const campaign = props.campaigns[index]
  const previous = props.campaigns[index - 1]
  if (campaign && previous)
    emit('move', { beforeCampaignId: previous.id, campaignId: campaign.id })
}

function moveDown(index: number): void {
  const campaign = props.campaigns[index]
  if (!campaign)
    return
  const afterNext = props.campaigns[index + 2]
  emit('move', { ...(afterNext ? { beforeCampaignId: afterNext.id } : {}), campaignId: campaign.id })
}
</script>

<template>
  <section class="planning-column queue-column" @dragover.prevent @drop="handleDrop($event)">
    <header class="planning-column-head">
      <div><span class="utility-label">近期承诺</span><h2>近期队列</h2></div>
      <strong>{{ String(props.campaigns.length).padStart(2, '0') }} / {{ CAMPAIGN_PLANNING_QUEUE_SOFT_LIMIT }}</strong>
    </header>
    <div v-if="overLimit" class="queue-warning" role="status">
      <TriangleAlert :size="16" />近期承诺已超过 {{ CAMPAIGN_PLANNING_QUEUE_SOFT_LIMIT }} 项；可以继续排队，但建议先完成或撤回一项。
    </div>
    <div v-if="props.campaigns.length" class="planning-card-list">
      <div
        v-for="(campaign, index) in props.campaigns"
        :key="campaign.id"
        class="queue-drop-target"
        @dragover.prevent
        @drop="handleDrop($event, campaign.id)"
      >
        <PlanningCampaignCard
          :busy="props.busy"
          :campaign="campaign"
          :can-move-down="index < props.campaigns.length - 1"
          :can-move-up="index > 0"
          draggable
          mode="queued"
          :position="index + 1"
          :project="projectsById.get(campaign.projectId ?? '')"
          :series="seriesById.get(campaign.series?.seriesId ?? '')"
          @archive="emit('archive', campaign)"
          @drag-start="event => handleDragStart(event, campaign.id)"
          @edit="emit('edit', campaign)"
          @move-down="moveDown(index)"
          @move-up="moveUp(index)"
          @start="emit('start', campaign)"
          @withdraw="emit('withdraw', campaign)"
        />
      </div>
    </div>
    <div v-else class="planning-column-empty">
      <ListEnd :size="22" />
      <p>把已承诺的候选企划拖到这里，或使用“入队”。</p>
    </div>
  </section>
</template>

<style scoped>
.planning-column {
  min-width: 0;
}

.queue-column {
  min-height: 280px;
  padding: 0 12px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: rgb(var(--warning-rgb) / 0.025);
}

.planning-column-head {
  display: flex;
  min-height: 62px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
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
  color: var(--warning);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
}

.planning-card-list {
  display: grid;
  gap: 10px;
}

.queue-drop-target {
  border-radius: 7px;
}

.queue-warning {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 10px;
  padding: 10px;
  border-left: 2px solid var(--warning);
  color: var(--warning);
  background: rgb(var(--warning-rgb) / 0.07);
  font-size: var(--text-xs);
  line-height: 1.55;
}

.planning-column-empty {
  display: flex;
  min-height: 180px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  border: 1px dashed var(--line-strong);
  border-radius: 7px;
  color: var(--ink-faint);
}

.planning-column-empty p {
  font-size: var(--text-sm);
}
</style>
