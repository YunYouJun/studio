<script setup lang="ts">
import type { Campaign, CampaignWorkbenchView, WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { Cloud, Plus, RefreshCw, Rows3 } from '@lucide/vue'
import { CAMPAIGN_STAGE_LABELS, getCampaignWorkbenchView } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, navigateTo, shallowRef, useFetch, useRoute, useSeoMeta, watch } from '#imports'
import CampaignWorkspace from '../components/CampaignWorkspace.vue'
import CreateCampaignDialog from '../components/CreateCampaignDialog.vue'
import CampaignPlanningWorkspace from '../components/planning/CampaignPlanningWorkspace.vue'
import ReceiptFeed from '../components/ReceiptFeed.vue'
import { Button } from '../components/ui/button'
import { Toolbar, ToolbarButton, ToolbarSeparator } from '../components/ui/toolbar'
import WorkflowRail from '../components/WorkflowRail.vue'

useSeoMeta({
  description: '同步内容项目、素材引用、平台发布结果和可审计回执。',
  title: '创作控制台',
})

const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  key: 'studio-workbench',
})
const route = useRoute()
const requestedCampaignId = typeof route.query.campaign === 'string' ? route.query.campaign : ''
const initialSeriesId = computed(() => typeof route.query.series === 'string' ? route.query.series : '')

function isWorkbenchView(value: unknown): value is CampaignWorkbenchView {
  return value === 'planning' || value === 'production' || value === 'complete'
}

function getInitialView(): CampaignWorkbenchView {
  if (isWorkbenchView(route.query.view))
    return route.query.view
  const requestedCampaign = data.value?.campaigns.find(campaign => campaign.id === requestedCampaignId)
  if (requestedCampaign)
    return getCampaignWorkbenchView(requestedCampaign.stage)
  if (data.value?.campaigns.some(campaign => getCampaignWorkbenchView(campaign.stage) === 'planning'))
    return 'planning'
  return 'production'
}

const activeView = shallowRef<CampaignWorkbenchView>(getInitialView())
const viewCampaigns = computed(() => data.value?.campaigns.filter(campaign => getCampaignWorkbenchView(campaign.stage) === activeView.value) ?? [])
const selectedCampaignId = shallowRef(viewCampaigns.value.some(campaign => campaign.id === requestedCampaignId)
  ? requestedCampaignId
  : viewCampaigns.value[0]?.id ?? '')
const createDialogOpen = shallowRef(route.query.create === '1')
const importing = shallowRef(false)

const selectedCampaign = computed(() => {
  return viewCampaigns.value.find(campaign => campaign.id === selectedCampaignId.value)
    ?? viewCampaigns.value[0]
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

async function importDemo(): Promise<void> {
  importing.value = true
  try {
    await $fetch('/api/campaigns/import-demo', { method: 'POST' })
    await refresh()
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

async function openAkUiCampaign(): Promise<void> {
  await navigateTo('/campaigns/ak-ui-ai-2019-ui-7d27bff2')
}
</script>

<template>
  <div class="control-page">
    <header class="control-header">
      <div class="control-title">
        <div class="control-kicker">
          <span class="signal-dot" />
          <span>CREATOR OPS / ACTIVE</span>
        </div>
        <div class="control-title-line">
          <h1>创作控制台</h1>
          <span>将项目状态、素材引用与发布回执收束为一份事实源。</span>
        </div>
      </div>
      <Toolbar class="control-actions" aria-label="工作台操作" loop>
        <div class="sync-readout" :data-ready="data?.sync.ready">
          <Cloud :size="18" />
          <div>
            <strong>{{ data?.sync.driver === 'cloudbase' ? 'CloudBase synced' : 'Local preview' }}</strong>
            <span>{{ data?.sync.collection ?? 'studio_campaigns' }}</span>
          </div>
        </div>
        <ToolbarSeparator />
        <ToolbarButton variant="outline" size="icon" aria-label="刷新工作台" :disabled="status === 'pending'" @click="refresh">
          <RefreshCw :size="17" />
        </ToolbarButton>
        <ToolbarButton @click="createDialogOpen = true">
          <Plus :size="17" />
          添加宣传企划
        </ToolbarButton>
      </Toolbar>
    </header>

    <section v-if="data" class="control-metrics" aria-label="工作台指标">
      <div><span>CANDIDATES</span><strong>{{ String(data.metrics.candidateCampaigns).padStart(2, '0') }}</strong><p>候选企划</p></div>
      <div><span>QUEUED</span><strong>{{ String(data.metrics.queuedCampaigns).padStart(2, '0') }}</strong><p>近期承诺</p></div>
      <div><span>ACTIVE</span><strong>{{ String(data.metrics.activeCampaigns).padStart(2, '0') }}</strong><p>正在推进</p></div>
      <div class="metric-context">
        <Rows3 :size="18" /><p>项目状态是事实源；skill 生成动作与回执，平台发布仍保留人工确认。</p>
      </div>
    </section>

    <nav v-if="data" class="workbench-views" aria-label="宣传企划工作视图">
      <button :aria-current="activeView === 'planning' ? 'page' : undefined" type="button" @click="selectView('planning')">
        <span>01</span><strong>规划</strong><small>候选池与近期队列</small>
      </button>
      <button :aria-current="activeView === 'production' ? 'page' : undefined" type="button" @click="selectView('production')">
        <span>02</span><strong>制作</strong><small>脚本、录制与发布准备</small>
      </button>
      <button :aria-current="activeView === 'complete' ? 'page' : undefined" type="button" @click="selectView('complete')">
        <span>03</span><strong>完成</strong><small>已发布、复盘与归档</small>
      </button>
    </nav>

    <WorkflowRail v-if="data && activeView === 'production'" :campaigns="viewCampaigns" />

    <div v-if="error" class="control-error" role="alert">
      <strong>工作台未能读取云端状态</strong>
      <p>{{ error.message }}</p>
      <Button variant="outline" @click="refresh">
        重试
      </Button>
    </div>

    <div v-else-if="status === 'pending' && !data" class="control-loading">
      <span />
      正在校验会话并同步工作台…
    </div>

    <CampaignPlanningWorkspace
      v-else-if="data && activeView === 'planning'"
      :campaigns="data.campaigns"
      :projects="data.projects"
      :series-options="data.series"
      @changed="refresh"
      @create="createDialogOpen = true"
    />

    <main v-else-if="data && viewCampaigns.length" class="control-grid">
      <aside class="campaign-selector">
        <header>
          <span class="utility-label">{{ activeView === 'production' ? 'In production' : 'Completed' }}</span>
          <strong>{{ String(viewCampaigns.length).padStart(2, '0') }}</strong>
        </header>
        <button
          v-for="(campaign, index) in viewCampaigns"
          :key="campaign.id"
          class="campaign-selector-item focus-ring"
          :class="{ selected: selectedCampaign?.id === campaign.id }"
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
    </main>

    <section v-else-if="data" class="control-empty">
      <div class="empty-radar" aria-hidden="true">
        <span />
      </div>
      <span class="utility-label">Nothing here yet</span>
      <h2>{{ activeView === 'production' ? '还没有正在制作的宣传企划。' : '还没有完成或归档的企划。' }}</h2>
      <p>{{ activeView === 'production' ? '先在规划视图建立候选企划，确认摘要、目标平台与唯一下一步后再开始制作。' : '完成发布或归档后，企划会保留在这里方便回查。' }}</p>
      <div>
        <Button @click="selectView('planning')">
          前往规划
        </Button>
        <Button v-if="!data.campaigns.length" variant="outline" :disabled="importing" @click="importDemo">
          {{ importing ? '正在导入' : '导入示例项目' }}
        </Button>
        <Button v-if="!data.campaigns.length && data.sync.driver === 'memory'" variant="outline" @click="openAkUiCampaign">
          接入 ak-ui 工作区
        </Button>
      </div>
    </section>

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
