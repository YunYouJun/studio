<script setup lang="ts">
import {
  createWorkbenchSnapshot,
  PLATFORM_LABELS,
  PUBLICATION_STATUS_LABELS,
} from '@yunyoujun/studio-core'
import { useSeoMeta } from '#imports'

useSeoMeta({
  title: '发布管理',
  description: '准备多平台发布包，并登记发布链接和复盘状态。',
})

const snapshot = createWorkbenchSnapshot()
const publications = snapshot.campaigns.flatMap(campaign => campaign.publications.map(publication => ({
  ...publication,
  campaignId: campaign.id,
  campaignTitle: campaign.title,
})))
</script>

<template>
  <div class="page-stack publications-page">
    <header class="publications-hero">
      <div>
        <p class="utility-label">
          Multi-platform desk
        </p>
        <h1>一份事实素材，<br><em>多份发布表达。</em></h1>
      </div>
      <p>
        自动化只负责生成草稿和检查项。账号授权、最终发布与链接确认仍由你完成，避免误发和平台风控。
      </p>
    </header>

    <section class="publication-board">
      <div class="publication-board-head">
        <span>内容项目</span>
        <span>平台</span>
        <span>状态</span>
        <span>发布结果</span>
      </div>
      <article v-for="publication in publications" :key="`${publication.campaignId}-${publication.platform}`" class="publication-row">
        <div>
          <strong>{{ publication.campaignTitle }}</strong>
          <span>{{ publication.campaignId }}</span>
        </div>
        <span class="platform-badge">{{ PLATFORM_LABELS[publication.platform] }}</span>
        <span class="publication-state" :data-status="publication.status">
          {{ PUBLICATION_STATUS_LABELS[publication.status] }}
        </span>
        <a v-if="publication.url" class="publication-link focus-ring" :href="publication.url" rel="noreferrer" target="_blank">
          打开发布页 ↗
        </a>
        <span v-else class="publication-empty">发布后登记 URL</span>
      </article>
    </section>

    <section class="receipt-rule">
      <div>
        <span class="utility-label">Manual approval</span>
        <strong>发布前</strong>
        <p>确认标题、正文、封面、标签、跳转链接和可见范围。</p>
      </div>
      <div>
        <span class="utility-label">Publication receipt</span>
        <strong>发布后</strong>
        <p>登记平台 URL、发布时间和平台内容 ID，形成不可混淆的回执。</p>
      </div>
      <div>
        <span class="utility-label">Review window</span>
        <strong>24h / 7d</strong>
        <p>分别采集首轮反馈和长尾表现，再决定是否继续投入该选题。</p>
      </div>
    </section>
  </div>
</template>
