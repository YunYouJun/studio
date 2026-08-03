<script setup lang="ts">
import type { Campaign, CampaignStage } from '@yunyoujun/studio-core'
import { CAMPAIGN_STAGE_LABELS, CAMPAIGN_STAGES } from '@yunyoujun/studio-core'
import { computed } from '#imports'

interface Props {
  campaigns: Campaign[]
}

const props = defineProps<Props>()

const stageCounts = computed<Record<CampaignStage, number>>(() => {
  return CAMPAIGN_STAGES.reduce<Record<CampaignStage, number>>((result, stage) => {
    result[stage] = props.campaigns.filter(campaign => campaign.stage === stage).length
    return result
  }, {
    draft: 0,
    measuring: 0,
    prepared: 0,
    published: 0,
    recorded: 0,
  })
})
</script>

<template>
  <section class="workflow-rail" aria-label="内容工作流总览">
    <div v-for="(stage, index) in CAMPAIGN_STAGES" :key="stage" class="workflow-node" :class="{ active: stageCounts[stage] > 0 }">
      <span class="workflow-index">{{ String(index + 1).padStart(2, '0') }}</span>
      <div>
        <strong>{{ CAMPAIGN_STAGE_LABELS[stage] }}</strong>
        <span>{{ stageCounts[stage] }} 项</span>
      </div>
      <i v-if="index < CAMPAIGN_STAGES.length - 1" aria-hidden="true" />
    </div>
  </section>
</template>
