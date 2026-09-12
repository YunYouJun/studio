<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import type { PublicationAdapterSnapshot } from '../../shared/publication-adapters'
import { computed, useFetch, useSeoMeta } from '#imports'
import PublicationWorkspace from '../components/publications/PublicationWorkspace.vue'
import { Button } from '../components/ui/button'

useSeoMeta({
  title: '发布审批',
  description: '准备多平台发布包，完成人工批准，并登记发布结果。',
})

const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  server: false,
  lazy: true,
  timeout: 20_000,
  key: 'studio-publications-workbench',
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
const publicationCampaigns = computed(() => data.value?.campaigns.filter(campaign => campaign.publications.length > 0) ?? [])
</script>

<template>
  <div class="page-stack publications-page">
    <div v-if="error" class="control-error" role="alert">
      <strong>发布审批工作台读取失败</strong>
      <p>{{ error.message }}</p>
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
