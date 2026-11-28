<script setup lang="ts">
import type { Campaign, WorkbenchSnapshot } from '@yunyoujun/studio-core'
import type { PublicationAdapterSnapshot } from '../../shared/publication-adapters'
import { computed, useFetch, useRoute, useSeoMeta } from '#imports'
import PublicationWorkspace from '../components/publications/PublicationWorkspace.vue'
import StudioErrorPanel from '../components/ui/StudioErrorPanel.vue'

useSeoMeta({
  title: '发布审批',
  description: '准备多平台发布包，完成人工批准，并登记发布结果。',
})

const route = useRoute()
const campaignId = computed(() => typeof route.query.campaign === 'string' ? route.query.campaign : '')
const endpoint = computed(() => campaignId.value ? `/api/campaigns/${encodeURIComponent(campaignId.value)}` : '/api/workbench')
const { data, error, refresh, status } = await useFetch<Campaign | WorkbenchSnapshot>(endpoint, {
  server: false,
  lazy: true,
  timeout: 20_000,
})
const { data: adapters, error: adaptersError, status: adaptersStatus } = await useFetch<PublicationAdapterSnapshot>('/api/publication-adapters', {
  server: false,
  lazy: true,
  timeout: 20_000,
  key: 'studio-publication-adapters',
})
const adapterSnapshot = computed<PublicationAdapterSnapshot>(() => {
  if (adapters.value)
    return adapters.value
  const detail = adaptersError.value
    ? 'Adapter 状态读取失败，可使用浏览器接力'
    : adaptersStatus.value === 'pending' || adaptersStatus.value === 'idle'
      ? '正在检查 Adapter 状态…'
      : '可使用浏览器接力'
  return {
    x: { browserHandoff: true, configured: false, detail },
  }
})
const publicationCampaigns = computed(() => {
  if (!data.value)
    return []
  const campaigns = 'campaigns' in data.value ? data.value.campaigns : [data.value]
  return campaigns.filter(campaign => campaign.publications.length > 0)
})
</script>

<template>
  <div class="page-stack publications-page">
    <StudioErrorPanel
      v-if="error"
      title="发布审批工作台读取失败"
      :error="error"
      back-to="/"
      back-label="返回创作控制台"
      @retry="refresh"
    />
    <div v-else-if="(status === 'idle' || status === 'pending') && !data" class="control-loading">
      <span />正在同步发布包与批准状态…
    </div>
    <PublicationWorkspace v-else-if="data" :adapters="adapterSnapshot" :campaigns="publicationCampaigns" @changed="refresh" />
  </div>
</template>
