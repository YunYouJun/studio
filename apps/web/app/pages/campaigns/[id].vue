<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { Database, Download, RefreshCw } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, shallowRef, useFetch, useRoute, useSeoMeta } from '#imports'
import CampaignContentWorkbench from '../../components/content/CampaignContentWorkbench.vue'
import { Button } from '../../components/ui/button'

const route = useRoute()
const campaignId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  key: `studio-campaign-content-${campaignId.value}`,
})
const importing = shallowRef(false)
const importError = shallowRef('')
const campaign = computed(() => data.value?.campaigns.find(candidate => candidate.id === campaignId.value))

useSeoMeta({
  description: '在同一 source revision 下审阅 Brief、脚本、分镜、视频预览和平台发布包。',
  title: 'Campaign 内容工作台',
})

async function importLocalAkUi(): Promise<void> {
  importing.value = true
  importError.value = ''
  try {
    await $fetch('/api/campaigns/import-local-ak-ui', { method: 'POST' })
    await refresh()
  }
  catch (cause) {
    importError.value = cause instanceof Error ? cause.message : '本地项目接入失败'
  }
  finally {
    importing.value = false
  }
}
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
    <div v-else-if="status === 'pending' && !data" class="control-loading">
      <span />正在对齐 Campaign 与 source revision…
    </div>
    <CampaignContentWorkbench v-else-if="campaign" :campaign="campaign" />
    <section v-else-if="data" class="campaign-not-found">
      <Database :size="28" />
      <span>{{ data.sync.driver === 'memory' ? 'LOCAL PREVIEW ISOLATED' : 'CAMPAIGN NOT FOUND' }}</span>
      <h1>当前会话里还看不到这个项目。</h1>
      <p v-if="data.sync.driver === 'memory'">
        本地默认使用独立内存库和 Studio Local 身份，因此不会自动读取 yunlefun 账号中的云端 Campaign。可以从当前工作区接入一份 ak-ui 本地副本；生产 Studio 登录 yunlefun 账号后仍读取原云端项目。
      </p>
      <p v-else>
        当前账号不拥有该 Campaign，或 URL 中的项目 ID 已失效。
      </p>
      <Button
        v-if="data.sync.driver === 'memory' && campaignId === 'ak-ui-ai-2019-ui-7d27bff2'"
        :disabled="importing"
        @click="importLocalAkUi"
      >
        <Download :size="16" />{{ importing ? '正在接入' : '接入本地 ak-ui 项目' }}
      </Button>
      <p v-if="importError" class="form-error" role="alert">
        {{ importError }}
      </p>
    </section>
  </div>
</template>

<style scoped>
.campaign-content-page {
  min-height: calc(100vh - 70px);
}

.campaign-not-found {
  display: grid;
  max-width: 720px;
  align-content: center;
  justify-items: start;
  min-height: 72vh;
}

.campaign-not-found > svg {
  color: var(--warning);
}

.campaign-not-found > span {
  margin-top: 20px;
  color: var(--interactive);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.66rem;
  letter-spacing: 0.1em;
}

.campaign-not-found h1 {
  margin: 16px 0;
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: clamp(2.5rem, 6vw, 5.5rem);
  letter-spacing: -0.05em;
  line-height: 0.95;
}

.campaign-not-found p {
  max-width: 650px;
  margin: 0 0 22px;
  color: var(--ink-soft);
  line-height: 1.8;
}
</style>
