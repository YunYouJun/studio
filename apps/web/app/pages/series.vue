<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { LibraryBig, Plus, RefreshCw } from '@lucide/vue'
import { shallowRef, useFetch, useSeoMeta } from '#imports'
import CreateSeriesDialog from '../components/series/CreateSeriesDialog.vue'
import SeriesWorkspace from '../components/series/SeriesWorkspace.vue'
import { Button } from '../components/ui/button'

useSeoMeta({
  description: '管理长期内容专栏、默认平台与栏目选题。',
  title: '内容专栏',
})

const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  server: false,
  lazy: true,
  timeout: 20_000,
  key: 'studio-series-workbench',
})
const createDialogOpen = shallowRef(false)
</script>

<template>
  <div class="page-stack series-page">
    <header class="series-page-head">
      <div>
        <span class="utility-label">Persistent editorial identity</span>
        <h1>内容专栏</h1>
        <p>专栏保存长期定位与默认平台；Campaign 负责每一期的事实、素材、批准与发布回执。</p>
      </div>
      <div class="series-page-actions">
        <Button variant="outline" :disabled="status === 'pending'" @click="refresh">
          <RefreshCw :size="16" />刷新
        </Button>
        <Button @click="createDialogOpen = true">
          <Plus :size="16" />新建专栏
        </Button>
      </div>
    </header>

    <div v-if="error" class="control-error" role="alert">
      <strong>专栏状态读取失败</strong>
      <p>{{ error.message }}</p>
      <Button variant="outline" @click="refresh">
        重试
      </Button>
    </div>
    <div v-else-if="(status === 'idle' || status === 'pending') && !data" class="control-loading">
      <span />正在同步专栏与栏目选题…
    </div>
    <SeriesWorkspace v-else-if="data" :campaigns="data.campaigns" :series="data.series" />

    <section class="series-boundary-note">
      <LibraryBig :size="21" />
      <p><strong>状态边界：</strong>Studio 持有专栏和期数；Drive/COS 持有视频；HyperFrames 与配音 Provider 只返回可审计生成回执。</p>
    </section>

    <CreateSeriesDialog v-model:open="createDialogOpen" @created="refresh" />
  </div>
</template>

<style scoped>
.series-page {
  gap: 28px;
}

.series-page-head {
  display: grid;
  align-items: end;
  gap: 24px;
  padding: 30px 0 4px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.series-page-head h1,
.series-page-head p {
  margin: 0;
}

.series-page-head h1 {
  margin-top: 8px;
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: clamp(2.8rem, 6vw, 5.4rem);
  line-height: 0.95;
}

.series-page-head p {
  max-width: 720px;
  margin-top: 16px;
  color: var(--ink-soft);
  line-height: 1.7;
}

.series-page-actions {
  display: flex;
  gap: 10px;
}

.series-boundary-note {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 18px;
  border-left: 2px solid var(--interactive);
  color: var(--ink-soft);
  background: rgb(var(--interactive-rgb) / 0.045);
}

.series-boundary-note p {
  margin: 0;
}

.series-boundary-note strong {
  color: var(--ink);
}

@media (max-width: 760px) {
  .series-page-head {
    align-items: start;
    grid-template-columns: 1fr;
  }
}
</style>
