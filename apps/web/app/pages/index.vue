<script setup lang="ts">
import { createWorkbenchSnapshot } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { useSeoMeta } from '#imports'
import CampaignStrip from '../components/CampaignStrip.vue'

useSeoMeta({
  title: '创作发射台',
  description: '管理正在推进的内容项目与下一步动作。',
})

const snapshot = createWorkbenchSnapshot()
const focusCampaign = snapshot.campaigns.find(campaign => campaign.stage === 'recorded') ?? snapshot.campaigns[0]
const ticketBarcodeWidths = [2, 1, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1]
</script>

<template>
  <div class="page-stack">
    <header class="dashboard-hero">
      <div class="hero-copy">
        <div class="hero-eyebrow">
          <span class="signal-dot" />
          <span class="utility-label">Creator operations / live</span>
        </div>
        <h1>
          今天只推进<br>
          <em>下一步。</em>
        </h1>
        <p>
          这里不再堆一张“以后要发”的清单。每个项目只保留当前状态、资产引用、发布记录和一个明确动作。
        </p>
      </div>

      <div class="focus-ticket">
        <div class="ticket-cutout top" />
        <div class="ticket-cutout bottom" />
        <div class="ticket-meta">
          <span class="utility-label">Now boarding</span>
          <span>Ready · 01</span>
        </div>
        <div class="ticket-route">
          <span>REC</span>
          <span class="ticket-route-line"><i /></span>
          <span>PUB</span>
        </div>
        <h2>{{ focusCampaign?.title }}</h2>
        <p>{{ focusCampaign?.nextAction }}</p>
        <a class="primary-action focus-ring" :href="`#campaign-${focusCampaign?.id}`">
          打开内容项目
          <span aria-hidden="true">→</span>
        </a>
        <div class="ticket-code" aria-hidden="true">
          <i v-for="(width, index) in ticketBarcodeWidths" :key="index" :style="{ width: `${width}px` }" />
        </div>
      </div>
    </header>

    <section class="metric-rail" aria-label="工作台概览">
      <div>
        <strong>{{ String(snapshot.metrics.activeCampaigns).padStart(2, '0') }}</strong>
        <span>推进中的内容项目</span>
      </div>
      <div>
        <strong>{{ String(snapshot.metrics.readyToPublish).padStart(2, '0') }}</strong>
        <span>等待生成发布包</span>
      </div>
      <div>
        <strong>{{ String(snapshot.metrics.recordedLinks).padStart(2, '0') }}</strong>
        <span>已登记发布链接</span>
      </div>
      <NuxtLink class="metric-link focus-ring" to="/skills">
        查看可用 skills
        <span aria-hidden="true">↗</span>
      </NuxtLink>
    </section>

    <section class="campaign-section">
      <div class="section-heading">
        <div>
          <p class="utility-label">
            Flight strips
          </p>
          <h2>内容项目跑道</h2>
        </div>
        <p>按“下一步”排序，而不是按灵感排序。</p>
      </div>

      <div class="campaign-list">
        <CampaignStrip
          v-for="(campaign, index) in snapshot.campaigns"
          :key="campaign.id"
          :campaign="campaign"
          :index="index"
        />
      </div>
    </section>

    <section class="workflow-callout">
      <div class="workflow-intro">
        <p class="utility-label">
          Operating rule
        </p>
        <h2>平台管状态，skill 做动作。</h2>
        <p>
          Studio 不需要自己实现录制、转码和文案生成。它向 skill 提供已确认的输入，接收结构化回执，再决定下一步。
        </p>
      </div>
      <ol class="workflow-steps">
        <li>
          <span>01</span>
          <strong>Open</strong>
          <p>读取内容项目与当前上下文。</p>
        </li>
        <li>
          <span>02</span>
          <strong>Prepare</strong>
          <p>生成待确认的分镜或发布包。</p>
        </li>
        <li>
          <span>03</span>
          <strong>Record</strong>
          <p>保存回执、链接和状态变化。</p>
        </li>
      </ol>
    </section>
  </div>
</template>
