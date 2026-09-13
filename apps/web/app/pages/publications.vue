<script setup lang="ts">
import type { Campaign, WorkbenchSnapshot } from '@yunyoujun/studio-core'
import type { PublicationAdapterSnapshot } from '../../shared/publication-adapters'
import { computed, useFetch, useRoute, useSeoMeta } from '#imports'
import PublicationWorkspace from '../components/publications/PublicationWorkspace.vue'
import { Button } from '../components/ui/button'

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
const { data: adapters } = await useFetch<PublicationAdapterSnapshot>('/api/publication-adapters', {
  server: false,
  lazy: true,
  timeout: 20_000,
  default: () => ({ x: { browserHandoff: true, configured: false, detail: 'Adapter 状态读取失败，可使用浏览器接力' } }),
  key: 'studio-publication-adapters',
})
const adapterSnapshot = computed(() => adapters.value ?? {
  x: { browserHandoff: true, configured: false, detail: 'Adapter 状态读取失败，可使用浏览器接力' },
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
    <div v-if="error" class="control-error" role="alert">
      <strong>发布审批工作台读取失败</strong>
      <p>{{ error.statusCode === 401 ? '当前会话与此 Studio 不匹配，请重新登录。' : error.statusCode === 404 ? '未找到此内容项目，请检查链接或当前账号。' : error.message }}</p>
      <a v-if="error.statusCode === 401" :href="`/login?redirect=${encodeURIComponent(route.fullPath)}`">重新登录</a>
      <Button variant="outline" @click="refresh">
        重试
      </Button>
    </div>
    <div v-else-if="(status === 'idle' || status === 'pending') && !data" class="control-loading">
      <span />正在同步发布包与批准状态…
    </div>
    <PublicationWorkspace v-else-if="data" :adapters="adapterSnapshot" :campaigns="publicationCampaigns" @changed="refresh" />
  </div>
</template>
