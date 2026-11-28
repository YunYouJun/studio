<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { computed, useFetch, useRoute, useSeoMeta } from '#imports'
import CampaignContentWorkbench from '../../components/content/CampaignContentWorkbench.vue'
import StudioErrorPanel from '../../components/ui/StudioErrorPanel.vue'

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
    <StudioErrorPanel
      v-if="error"
      title="内容工作台读取失败"
      :error="error"
      back-to="/"
      back-label="返回创作控制台"
      @retry="refresh"
    />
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
