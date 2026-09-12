<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { useFetch, useRuntimeConfig, useSeoMeta } from '#imports'
import AssetWorkspace from '../components/assets/AssetWorkspace.vue'
import { Button } from '../components/ui/button'

useSeoMeta({
  title: '素材引用',
  description: '管理由 Drive 托管、Studio 引用的创作素材。',
})

const config = useRuntimeConfig()
const driveOrigin = String(config.public.driveOrigin)
const { data, error, refresh, status } = await useFetch<WorkbenchSnapshot>('/api/workbench', {
  server: false,
  lazy: true,
  timeout: 20_000,
  key: 'studio-assets-workbench',
})
</script>

<template>
  <div class="page-stack integration-page">
    <header class="integration-hero">
      <div>
        <p class="utility-label">
          Drive asset gateway
        </p>
        <h1>素材留在 Drive，<br><em>Studio 固定引用。</em></h1>
      </div>
      <div class="integration-summary">
        <span class="state-light" />
        <div>
          <strong>审批前固定素材事实</strong>
          <p>Drive 管理私有 COS 与素材生命周期；Studio 只保存 asset ID、类型和不可变 SHA-256。</p>
        </div>
      </div>
    </header>

    <section class="integration-flow" aria-label="素材流转边界">
      <div>
        <span>01</span>
        <strong>Drive</strong>
        <p>上传成片和封面，取得稳定素材标识。</p>
      </div>
      <i aria-hidden="true">→</i>
      <div>
        <span>02</span>
        <strong>Studio</strong>
        <p>登记 asset ID 与 SHA-256，绑定 Campaign revision。</p>
      </div>
      <i aria-hidden="true">→</i>
      <div>
        <span>03</span>
        <strong>Approval</strong>
        <p>内容或素材变化后，已有批准自动失效。</p>
      </div>
    </section>

    <div v-if="error" class="control-error" role="alert">
      <strong>素材工作台读取失败</strong>
      <p>{{ error.message }}</p>
      <Button variant="outline" @click="refresh">
        重试
      </Button>
    </div>
    <div v-else-if="(status === 'idle' || status === 'pending') && !data" class="control-loading">
      <span />正在同步素材引用…
    </div>
    <AssetWorkspace v-else-if="data" :campaigns="data.campaigns" @changed="refresh" />

    <section class="integration-warning">
      <span aria-hidden="true">!</span>
      <div>
        <strong>Picker 接入前的安全落地</strong>
        <p>当前可手工登记 Drive 返回的稳定引用；不会要求 COS 密钥或保存长期签名 URL。Picker 上线后只需替换录入界面，审批与领域模型无需改动。</p>
      </div>
      <a class="text-action focus-ring" :href="driveOrigin" rel="noreferrer" target="_blank">
        打开 Drive <span aria-hidden="true">↗</span>
      </a>
    </section>
  </div>
</template>
