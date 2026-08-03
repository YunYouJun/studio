<script setup lang="ts">
import { createWorkbenchSnapshot } from '@yunyoujun/studio-core'
import { useRuntimeConfig, useSeoMeta } from '#imports'

useSeoMeta({
  title: '素材引用',
  description: '管理由 Drive 托管、Studio 引用的创作素材。',
})

const config = useRuntimeConfig()
const snapshot = createWorkbenchSnapshot()
const assets = snapshot.campaigns.flatMap(campaign => campaign.assets.map(asset => ({
  ...asset,
  campaignTitle: campaign.title,
})))
const driveOrigin = String(config.public.driveOrigin)
</script>

<template>
  <div class="page-stack integration-page">
    <header class="integration-hero">
      <div>
        <p class="utility-label">
          Drive asset gateway
        </p>
        <h1>素材留在 Drive，<br><em>Studio 只记引用。</em></h1>
      </div>
      <div class="integration-summary">
        <span class="state-light" />
        <div>
          <strong>安全边界已确定</strong>
          <p>Drive 管理私有 COS、签名 URL 和素材生命周期；Studio 只保存 asset ID 与 SHA-256。</p>
        </div>
      </div>
    </header>

    <section class="integration-flow" aria-label="素材流转边界">
      <div>
        <span>01</span>
        <strong>Studio</strong>
        <p>发起选择请求，不接触 COS 密钥。</p>
      </div>
      <i aria-hidden="true">→</i>
      <div>
        <span>02</span>
        <strong>Drive</strong>
        <p>鉴权、选择素材，并返回稳定引用。</p>
      </div>
      <i aria-hidden="true">→</i>
      <div>
        <span>03</span>
        <strong>Private COS</strong>
        <p>保存原始字节，只签发短期访问能力。</p>
      </div>
    </section>

    <section class="asset-board">
      <div class="section-heading">
        <div>
          <p class="utility-label">
            References / {{ String(assets.length).padStart(2, '0') }}
          </p>
          <h2>已关联素材</h2>
        </div>
        <a class="text-action focus-ring" :href="driveOrigin" rel="noreferrer" target="_blank">
          打开 Drive <span aria-hidden="true">↗</span>
        </a>
      </div>

      <div v-if="assets.length" class="asset-list">
        <article v-for="asset in assets" :key="asset.assetId" class="asset-row">
          <span class="asset-kind">{{ asset.kind }}</span>
          <div>
            <strong>{{ asset.label }}</strong>
            <p>{{ asset.campaignTitle }}</p>
          </div>
          <code>{{ asset.assetId }}</code>
          <span class="asset-integrity" :class="{ ready: asset.sha256 }">
            {{ asset.sha256 ? 'SHA-256 已固定' : '等待 Picker 回填哈希' }}
          </span>
        </article>
      </div>
      <p v-else class="empty-state">
        还没有素材引用。先在 Drive 完成上传，再从内容项目中选择。
      </p>
    </section>

    <section class="integration-warning">
      <span aria-hidden="true">!</span>
      <div>
        <strong>当前接线状态</strong>
        <p><code>@yunlefun/assets</code> 图片契约已对齐；Drive 的 Picker 页面与服务端 <code>/api/v1/library/assets</code> 上线后，再启用站内选择按钮。视频仍需先在 Drive 上传，等契约扩展后再接入选择器；此处不会临时绕过边界直连 COS。</p>
      </div>
    </section>
  </div>
</template>
