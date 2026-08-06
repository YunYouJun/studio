<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { computed } from '#imports'

interface Props {
  campaigns: Campaign[]
}

const props = defineProps<Props>()

const assets = computed(() => props.campaigns.flatMap(campaign => campaign.assets.map(asset => ({
  ...asset,
  campaignId: campaign.id,
  campaignTitle: campaign.title,
}))))
</script>

<template>
  <section class="asset-board">
    <div class="section-heading">
      <div>
        <p class="utility-label">
          References / {{ String(assets.length).padStart(2, '0') }}
        </p>
        <h2>已关联素材</h2>
      </div>
      <p>只有完整的 asset ID 与 SHA-256 才能进入发布审批。</p>
    </div>

    <div v-if="assets.length" class="asset-list">
      <article v-for="asset in assets" :key="`${asset.campaignId}-${asset.assetId}`" class="asset-row">
        <span class="asset-kind">{{ asset.kind }}</span>
        <div>
          <strong>{{ asset.label }}</strong>
          <p>{{ asset.campaignTitle }}</p>
        </div>
        <code>{{ asset.assetId }}</code>
        <span class="asset-integrity ready">SHA-256 已固定</span>
      </article>
    </div>
    <p v-else class="empty-state">
      还没有素材引用。先在 Drive 完成上传，再在上方登记稳定引用。
    </p>
  </section>
</template>
