<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { RefreshCw } from '@lucide/vue'
import { computed, useFetch, useRoute, useSeoMeta } from '#imports'
import CampaignContentWorkbench from '../../components/content/CampaignContentWorkbench.vue'
import { Button } from '../../components/ui/button'

const route = useRoute()
const campaignId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const { data: campaign, error, refresh, status } = await useFetch<Campaign>(() => `/api/campaigns/${encodeURIComponent(campaignId.value)}`, {
  server: false,
  lazy: true,
  timeout: 20_000,
})

useSeoMeta({
  description: '在同一 source revision 下审阅 Brief、脚本、分镜、视频预览和平台发布包。',
  title: 'Campaign 内容工作台',
})
</script>

<template>
  <div class="campaign-content-page">
    <div v-if="error" class="control-error" role="alert">
      <strong>内容工作台读取失败</strong>
      <p>{{ error.message }}</p>
      <Button variant="outline" @click="refresh">
        <RefreshCw :size="15" />重试
      </Button>
    </div>
    <div v-else-if="(status === 'idle' || status === 'pending') && !campaign" class="control-loading">
      <span />正在对齐 Campaign 与 source revision…
    </div>
    <CampaignContentWorkbench v-else-if="campaign" :campaign="campaign" @changed="refresh" />
  </div>
</template>

<style scoped>
.campaign-content-page {
  min-height: calc(100vh - 70px);
}
</style>
