<script setup lang="ts">
import type { Campaign, ContentSeries, StudioProject } from '@yunyoujun/studio-core'
import { Filter, Plus, Search } from '@lucide/vue'
import { getQueuedCampaigns } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef } from '#imports'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import CampaignQueue from './CampaignQueue.vue'
import CandidatePool from './CandidatePool.vue'
import EditPlanningCampaignDialog from './EditPlanningCampaignDialog.vue'
import StartCampaignDialog from './StartCampaignDialog.vue'

interface Props {
  campaigns: Campaign[]
  projects: StudioProject[]
  seriesOptions: ContentSeries[]
}

interface Emits {
  (event: 'changed'): void
  (event: 'create'): void
}

interface MovePayload {
  beforeCampaignId?: string
  campaignId: string
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const query = shallowRef('')
const projectFilter = shallowRef('')
const startCampaign = shallowRef<Campaign>()
const editCampaign = shallowRef<Campaign>()
const startDialogOpen = shallowRef(false)
const editDialogOpen = shallowRef(false)
const { errorMessage, pending, run } = useWorkbenchMutation()

const candidates = computed(() => {
  const normalizedQuery = query.value.trim().toLocaleLowerCase('zh-CN')
  return props.campaigns
    .filter(campaign => campaign.stage === 'candidate')
    .filter(campaign => !projectFilter.value || campaign.projectId === projectFilter.value)
    .filter(campaign => !normalizedQuery
      || `${campaign.title} ${campaign.promotionReason ?? ''}`.toLocaleLowerCase('zh-CN').includes(normalizedQuery))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
})
const queue = computed(() => getQueuedCampaigns(props.campaigns))

async function mutate(campaign: Campaign, body: Record<string, unknown>): Promise<void> {
  const result = await run(() => $fetch(`/api/campaigns/${campaign.id}/planning`, {
    body: { expectedRevision: campaign.revision, ...body },
    method: 'PATCH',
  }))
  if (result)
    emit('changed')
}

async function enqueue(campaign: Campaign): Promise<void> {
  await mutate(campaign, { action: 'enqueue' })
}

async function move(payload: MovePayload): Promise<void> {
  const campaign = props.campaigns.find(item => item.id === payload.campaignId)
  if (!campaign)
    return
  await mutate(campaign, {
    action: 'move',
    ...(payload.beforeCampaignId ? { beforeCampaignId: payload.beforeCampaignId } : {}),
  })
}

async function withdraw(campaign: Campaign): Promise<void> {
  await mutate(campaign, { action: 'withdraw' })
}

async function archive(campaign: Campaign): Promise<void> {
  await mutate(campaign, { action: 'archive' })
}

function openStart(campaign: Campaign): void {
  startCampaign.value = campaign
  startDialogOpen.value = true
}

function openEdit(campaign: Campaign): void {
  editCampaign.value = campaign
  editDialogOpen.value = true
}
</script>

<template>
  <section class="planning-workspace" :aria-busy="pending">
    <header class="planning-toolbar">
      <div class="planning-filter">
        <Search :size="15" />
        <Input v-model="query" aria-label="搜索宣传企划" placeholder="搜索主题或宣传理由" />
      </div>
      <label class="planning-project-filter">
        <Filter :size="14" />
        <select v-model="projectFilter" class="ui-select focus-ring" aria-label="按项目筛选候选池">
          <option value="">全部项目</option>
          <option v-for="project in props.projects" :key="project.id" :value="project.id">
            {{ project.title }}
          </option>
        </select>
      </label>
      <Button @click="emit('create')">
        <Plus :size="16" />添加宣传企划
      </Button>
    </header>

    <p v-if="errorMessage" class="form-error" role="alert">
      {{ errorMessage }}
    </p>

    <div class="planning-board">
      <CandidatePool
        :busy="pending"
        :campaigns="candidates"
        :projects="props.projects"
        :series-options="props.seriesOptions"
        @archive="archive"
        @edit="openEdit"
        @enqueue="enqueue"
        @start="openStart"
      />
      <CampaignQueue
        :busy="pending"
        :campaigns="queue"
        :projects="props.projects"
        :series-options="props.seriesOptions"
        @archive="archive"
        @edit="openEdit"
        @move="move"
        @start="openStart"
        @withdraw="withdraw"
      />
    </div>

    <StartCampaignDialog
      v-model:open="startDialogOpen"
      :campaign="startCampaign"
      :series-options="props.seriesOptions"
      @started="emit('changed')"
    />
    <EditPlanningCampaignDialog
      v-model:open="editDialogOpen"
      :campaign="editCampaign"
      @saved="emit('changed')"
    />
  </section>
</template>

<style scoped>
.planning-workspace {
  display: grid;
  gap: 14px;
}

.planning-toolbar {
  display: grid;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--panel-background);
  grid-template-columns: minmax(220px, 1fr) minmax(180px, 0.5fr) auto;
}

.planning-filter,
.planning-project-filter {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-faint);
}

.planning-filter :deep(.ui-input) {
  width: 100%;
}

.planning-project-filter .ui-select {
  width: 100%;
}

.planning-board {
  display: grid;
  align-items: start;
  gap: 16px;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
}

@media (max-width: 980px) {
  .planning-toolbar,
  .planning-board {
    grid-template-columns: 1fr;
  }
}
</style>
