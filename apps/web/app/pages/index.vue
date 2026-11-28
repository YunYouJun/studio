<script setup lang="ts">
import type { Campaign, CampaignWorkbenchView, WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { CAMPAIGN_STAGE_LABELS, getCampaignWorkbenchView } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, navigateTo, shallowRef, useFetch, useRoute, useSeoMeta, watch } from '#imports'
import CampaignWorkspace from '../components/CampaignWorkspace.vue'
import CreateCampaignDialog from '../components/CreateCampaignDialog.vue'
import ProjectOverview from '../components/home/ProjectOverview.vue'
import StudioCommandHeader from '../components/home/StudioCommandHeader.vue'
import WorkbenchViewSwitcher from '../components/home/WorkbenchViewSwitcher.vue'
import CampaignPlanningWorkspace from '../components/planning/CampaignPlanningWorkspace.vue'
import ReceiptFeed from '../components/ReceiptFeed.vue'
import { Button } from '../components/ui/button'
import StudioErrorPanel from '../components/ui/StudioErrorPanel.vue'
import { Tabs, TabsContent } from '../components/ui/tabs'
import WorkflowRail from '../components/WorkflowRail.vue'
import { getApiErrorMessage } from '../utils/api-errors'

useSeoMeta({
  description: '同步内容项目、素材引用、平台发布结果和可审计回执。',
  title: '创作控制台',
})

const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  server: false,
  lazy: true,
  timeout: 20_000,
  key: 'studio-workbench',
})
const route = useRoute()
const requestedCampaignId = computed(() => typeof route.query.campaign === 'string' ? route.query.campaign : '')
const initialSeriesId = computed(() => typeof route.query.series === 'string' ? route.query.series : '')

function isWorkbenchView(value: unknown): value is CampaignWorkbenchView {
  return value === 'planning' || value === 'production' || value === 'complete'
}

const activeView = shallowRef<CampaignWorkbenchView>(isWorkbenchView(route.query.view) ? route.query.view : 'production')
const hasInitializedView = shallowRef(isWorkbenchView(route.query.view))
const viewCampaigns = computed(() => data.value?.campaigns.filter(campaign => getCampaignWorkbenchView(campaign.stage) === activeView.value) ?? [])
const selectedCampaignId = shallowRef(requestedCampaignId.value)
const createDialogOpen = shallowRef(route.query.create === '1')
const importing = shallowRef(false)
const importError = shallowRef('')

const selectedCampaign = computed(() => {
  return viewCampaigns.value.find(campaign => campaign.id === selectedCampaignId.value)
    ?? viewCampaigns.value[0]
})
const viewCounts = computed<Record<CampaignWorkbenchView, number>>(() => {
  return (data.value?.campaigns ?? []).reduce<Record<CampaignWorkbenchView, number>>((counts, campaign) => {
    counts[getCampaignWorkbenchView(campaign.stage)] += 1
    return counts
  }, { complete: 0, planning: 0, production: 0 })
})
const executionReceipts = computed(() => data.value?.receipts.filter(receipt => (
  receipt.kind !== 'campaign_planning_updated' && receipt.kind !== 'campaign_started'
)) ?? [])

function getCampaignSeriesLabel(campaign: Campaign): string {
  if (!campaign.series)
    return ''
  const series = data.value?.series.find(item => item.id === campaign.series?.seriesId)
  if (!series)
    return ''
  return campaign.series.episodeNumber
    ? `${series.title} #${String(campaign.series.episodeNumber).padStart(2, '0')}`
    : `${series.title} · 期数待定`
}

watch(data, (snapshot) => {
  if (!snapshot)
    return
  const requested = snapshot.campaigns.find(campaign => campaign.id === requestedCampaignId.value)
  if (!hasInitializedView.value) {
    if (requested) {
      activeView.value = getCampaignWorkbenchView(requested.stage)
      selectedCampaignId.value = requested.id
    }
    else if (snapshot.campaigns.some(campaign => getCampaignWorkbenchView(campaign.stage) === 'planning')) {
      activeView.value = 'planning'
    }
    else {
      activeView.value = 'production'
    }
    hasInitializedView.value = true
  }
}, { immediate: true })

watch(requestedCampaignId, (campaignId) => {
  if (!campaignId || !data.value)
    return
  const requested = data.value.campaigns.find(campaign => campaign.id === campaignId)
  if (!requested)
    return
  activeView.value = getCampaignWorkbenchView(requested.stage)
  selectedCampaignId.value = requested.id
})

watch(viewCampaigns, (campaigns) => {
  if (!campaigns?.length) {
    selectedCampaignId.value = ''
    return
  }
  if (!campaigns.some(campaign => campaign.id === selectedCampaignId.value))
    selectedCampaignId.value = campaigns[0]?.id ?? ''
}, { deep: false })

watch(() => route.query.view, (view) => {
  if (isWorkbenchView(view))
    activeView.value = view
})

async function selectView(view: CampaignWorkbenchView): Promise<void> {
  activeView.value = view
  await navigateTo({ path: '/', query: { view } }, { replace: true })
}

async function handleViewUpdate(view: string | number): Promise<void> {
  if (isWorkbenchView(view))
    await selectView(view)
}

async function importDemo(): Promise<void> {
  importing.value = true
  importError.value = ''
  try {
    await $fetch('/api/campaigns/import-demo', { method: 'POST' })
    await refresh()
  }
  catch (error) {
    importError.value = (error as { statusCode?: number }).statusCode === 409
      ? '示例项目没有导入：工作区里已有同名示例且内容不同，为避免覆盖已停止。'
      : `示例项目没有导入：${getApiErrorMessage(error)}`
  }
  finally {
    importing.value = false
  }
}

async function handleCampaignCreated(): Promise<void> {
  await refresh()
  activeView.value = 'planning'
  await navigateTo({ path: '/', query: { view: 'planning' } }, { replace: true })
}
</script>

<template>
  <div class="control-page">
    <StudioCommandHeader
      :pending="status === 'pending'"
      :sync="data?.sync"
      @create="createDialogOpen = true"
      @refresh="refresh"
    />

    <StudioErrorPanel
      v-if="error"
      title="创作控制台读取失败"
      :error="error"
      @retry="refresh"
    />

    <div v-else-if="(status === 'idle' || status === 'pending') && !data" class="control-loading">
      <span />
      正在校验会话并同步工作台…
    </div>

    <Tabs
      v-else-if="data"
      class="workbench-tabs"
      :model-value="activeView"
      @update:model-value="handleViewUpdate"
    >
      <WorkbenchViewSwitcher :counts="viewCounts" />

      <TabsContent class="workbench-view-content" :value="activeView">
        <WorkflowRail v-if="activeView === 'production'" :campaigns="viewCampaigns" />

        <CampaignPlanningWorkspace
          v-if="activeView === 'planning'"
          :campaigns="data.campaigns"
          :projects="data.projects"
          :series-options="data.series"
          @changed="refresh"
          @create="createDialogOpen = true"
        />

        <div v-else-if="viewCampaigns.length" class="control-grid">
          <aside class="campaign-selector">
            <header>
              <span class="utility-label">{{ activeView === 'production' ? '制作中' : '已完成' }}</span>
              <strong>{{ String(viewCampaigns.length).padStart(2, '0') }}</strong>
            </header>
            <button
              v-for="(campaign, index) in viewCampaigns"
              :key="campaign.id"
              class="campaign-selector-item focus-ring"
              :class="{ selected: selectedCampaign?.id === campaign.id }"
              :data-campaign-stage="campaign.stage"
              type="button"
              @click="selectedCampaignId = campaign.id"
            >
              <span>{{ String(index + 1).padStart(2, '0') }}</span>
              <div>
                <strong>{{ campaign.title }}</strong>
                <p>{{ getCampaignSeriesLabel(campaign) || CAMPAIGN_STAGE_LABELS[campaign.stage] }} · {{ campaign.nextAction || campaign.promotionReason }}</p>
              </div>
            </button>
          </aside>

          <CampaignWorkspace
            v-if="selectedCampaign"
            :campaign="selectedCampaign"
            :receipts="data.receipts"
            @changed="refresh"
          />
          <ReceiptFeed :receipts="executionReceipts" />
        </div>

        <section v-else class="control-empty">
          <div class="empty-radar" aria-hidden="true">
            <span />
          </div>
          <span class="utility-label">当前阶段为空</span>
          <h2>{{ activeView === 'production' ? '还没有正在制作的宣传企划。' : '还没有完成或归档的企划。' }}</h2>
          <p>{{ activeView === 'production' ? '先在规划视图建立候选企划，确认摘要、目标平台与唯一下一步后再开始制作。' : '完成发布或归档后，企划会保留在这里方便回查。' }}</p>
          <div>
            <Button @click="selectView('planning')">
              前往规划
            </Button>
            <Button v-if="!data.campaigns.length" variant="outline" :disabled="importing" @click="importDemo">
              {{ importing ? '正在导入' : '导入示例项目' }}
            </Button>
          </div>
          <p v-if="importError" class="control-empty-error" role="alert">
            {{ importError }}
          </p>
        </section>
      </TabsContent>
    </Tabs>

    <details v-if="data?.projects.length" class="projects-disclosure ui-panel">
      <summary>
        <span>按项目查看全部宣传企划（{{ data.projects.length }} 个项目）</span>
        <small>展开快速跳转至项目页面</small>
      </summary>
      <div class="projects-disclosure-body">
        <ProjectOverview :projects="data.projects" :campaigns="data.campaigns" />
      </div>
    </details>

    <CreateCampaignDialog
      v-model:open="createDialogOpen"
      :campaign-options="data?.campaigns ?? []"
      :initial-series-id="initialSeriesId"
      :projects="data?.projects ?? []"
      :series-options="data?.series ?? []"
      @created="handleCampaignCreated"
    />
  </div>
</template>

<style scoped>
.control-empty-error {
  max-width: 560px;
  margin: 16px 0 0;
  color: var(--danger);
  font-size: var(--text-sm);
  line-height: 1.7;
}

.workbench-tabs {
  gap: 18px;
}

.workbench-tabs :deep(.workbench-view-content) {
  display: grid;
  min-height: 0;
  gap: 22px;
  padding: 0;
}

.projects-disclosure {
  padding: 0;
  overflow: hidden;
}

.projects-disclosure summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  cursor: pointer;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}

.projects-disclosure summary small {
  color: var(--ink-faint);
  font-size: var(--text-xs);
  font-weight: 400;
}

.projects-disclosure-body {
  padding: 0 18px 18px;
  border-top: 1px solid var(--line);
}
</style>
