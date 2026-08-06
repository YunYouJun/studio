<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { useFetch, useSeoMeta } from '#imports'
import PublicationWorkspace from '../components/publications/PublicationWorkspace.vue'
import { Button } from '../components/ui/button'

useSeoMeta({
  title: '发布审批',
  description: '准备多平台发布包，完成人工批准，并登记发布结果。',
})

const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  key: 'studio-publications-workbench',
})
</script>

<template>
  <div class="page-stack publications-page">
    <header class="publications-hero">
      <div>
        <p class="utility-label">
          Approval-gated publishing
        </p>
        <h1>AI 准备内容，<br><em>你决定是否发布。</em></h1>
      </div>
      <p>
        每个平台发布包都固定标题、正文、封面文案、素材引用和哈希。只有你明确批准后，未来的自动发布 Adapter 才能执行。
      </p>
    </header>

    <div v-if="error" class="control-error" role="alert">
      <strong>发布审批工作台读取失败</strong>
      <p>{{ error.message }}</p>
      <Button variant="outline" @click="refresh">
        重试
      </Button>
    </div>
    <div v-else-if="status === 'pending' && !data" class="control-loading">
      <span />正在同步发布包与批准状态…
    </div>
    <PublicationWorkspace v-else-if="data" :campaigns="data.campaigns" @changed="refresh" />

    <section class="receipt-rule">
      <div>
        <span class="utility-label">Prepare</span>
        <strong>固定内容</strong>
        <p>标题、正文、标签、CTA 与素材共同生成不可变内容哈希。</p>
      </div>
      <div>
        <span class="utility-label">Approve</span>
        <strong>人工确认</strong>
        <p>批准记录绑定用户、平台、Campaign revision，并在 30 分钟后过期。</p>
      </div>
      <div>
        <span class="utility-label">Publish adapter</span>
        <strong>受控执行</strong>
        <p>平台 Adapter 只能消费仍有效的批准；失败必须写回可审计回执。</p>
      </div>
    </section>
  </div>
</template>
