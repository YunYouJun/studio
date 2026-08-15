<script setup lang="ts">
import type { Campaign, WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { Cloud, Plus, RefreshCw, Rows3 } from '@lucide/vue'
import { CAMPAIGN_STAGE_LABELS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, navigateTo, shallowRef, useFetch, useRoute, useSeoMeta, watch } from '#imports'
import CampaignWorkspace from '../components/CampaignWorkspace.vue'
import CreateCampaignDialog from '../components/CreateCampaignDialog.vue'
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
const selectedCampaignId = shallowRef(data.value?.campaigns.some(campaign => campaign.id === requestedCampaignId)
  ? requestedCampaignId
  : data.value?.campaigns[0]?.id ?? '')
const createDialogOpen = shallowRef(route.query.create === '1')
const importing = shallowRef(false)

const selectedCampaign = computed(() => {
  return data.value?.campaigns.find(campaign => campaign.id === selectedCampaignId.value)
    ?? data.value?.campaigns[0]
})

function getCampaignSeriesLabel(campaign: Campaign): string {
  if (!campaign.series)
    return ''
  const series = data.value?.series.find(item => item.id === campaign.series?.seriesId)
  return series ? `${series.title} #${String(campaign.series.episodeNumber).padStart(2, '0')}` : ''
}

watch(() => data.value?.campaigns, (campaigns) => {
  if (!campaigns?.length) {
    selectedCampaignId.value = ''
    return
  }
  if (!campaigns.some(campaign => campaign.id === selectedCampaignId.value))
    selectedCampaignId.value = campaigns[0]?.id ?? ''
})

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
  if (route.query.create || route.query.series)
    await navigateTo('/')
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
          新建内容项目
        </ToolbarButton>
      </Toolbar>
    </header>

    <section v-if="data" class="control-metrics" aria-label="工作台指标">
      <div><span>ACTIVE</span><strong>{{ String(data.metrics.activeCampaigns).padStart(2, '0') }}</strong><p>正在推进</p></div>
      <div><span>READY</span><strong>{{ String(data.metrics.readyToPublish).padStart(2, '0') }}</strong><p>等待发布</p></div>
      <div><span>LINKED</span><strong>{{ String(data.metrics.recordedLinks).padStart(2, '0') }}</strong><p>已登记链接</p></div>
      <div class="metric-context">
        <Rows3 :size="18" /><p>项目状态是事实源；skill 生成动作与回执，平台发布仍保留人工确认。</p>
      </div>
    </section>

    <WorkflowRail v-if="data" :campaigns="data.campaigns" />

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

    <main v-else-if="data?.campaigns.length" class="control-grid">
      <aside class="campaign-selector">
        <header>
          <span class="utility-label">Mission queue</span>
          <strong>{{ String(data.campaigns.length).padStart(2, '0') }}</strong>
        </header>
        <button
          v-for="(campaign, index) in data.campaigns"
          :key="campaign.id"
          class="campaign-selector-item focus-ring"
          :class="{ selected: selectedCampaign?.id === campaign.id }"
          type="button"
          @click="selectedCampaignId = campaign.id"
        >
          <span>{{ String(index + 1).padStart(2, '0') }}</span>
          <div>
            <strong>{{ campaign.title }}</strong>
            <p>{{ getCampaignSeriesLabel(campaign) || CAMPAIGN_STAGE_LABELS[campaign.stage] }} · {{ campaign.nextAction }}</p>
          </div>
        </button>
      </aside>

      <CampaignWorkspace
        v-if="selectedCampaign"
        :campaign="selectedCampaign"
        :receipts="data.receipts"
        @changed="refresh"
      />
      <ReceiptFeed :receipts="data.receipts" />
    </main>

    <section v-else-if="data" class="control-empty">
      <div class="empty-radar" aria-hidden="true">
        <span />
      </div>
      <span class="utility-label">No missions queued</span>
      <h2>先用一个真实项目跑通闭环。</h2>
      <p>建议从正在开发、能在 45 秒内展示价值的项目开始。你也可以先导入三条示例数据熟悉操作。</p>
      <div>
        <Button @click="createDialogOpen = true">
          <Plus :size="17" />创建第一个项目
        </Button>
        <Button variant="outline" :disabled="importing" @click="importDemo">
          {{ importing ? '正在导入' : '导入示例项目' }}
        </Button>
        <Button v-if="data.sync.driver === 'memory'" variant="outline" @click="openAkUiCampaign">
          接入 ak-ui 工作区
        </Button>
      </div>
    </section>

    <CreateCampaignDialog
      v-model:open="createDialogOpen"
      :campaign-options="data?.campaigns ?? []"
      :initial-series-id="initialSeriesId"
      :series-options="data?.series ?? []"
      @created="handleCampaignCreated"
    />
  </div>
</template>
