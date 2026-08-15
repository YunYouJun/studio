<script setup lang="ts">
import type { Campaign, CampaignStage } from '@yunyoujun/studio-core'
import { CAMPAIGN_EXECUTION_STAGES, CAMPAIGN_STAGE_LABELS, getCampaignWorkbenchView } from '@yunyoujun/studio-core'
import { computed } from '#imports'

interface Props {
  campaigns: Campaign[]
}

const props = defineProps<Props>()
const productionStages = CAMPAIGN_EXECUTION_STAGES.filter(stage => getCampaignWorkbenchView(stage) === 'production')

const stageCounts = computed<Record<CampaignStage, number>>(() => {
  return productionStages.reduce<Record<CampaignStage, number>>((result, stage) => {
    result[stage] = props.campaigns.filter(campaign => campaign.stage === stage).length
    return result
  }, {
    archived: 0,
    candidate: 0,
    draft: 0,
    measuring: 0,
    prepared: 0,
    published: 0,
    queued: 0,
    recorded: 0,
  })
})
</script>

<template>
  <section class="workflow-rail" aria-label="内容工作流总览">
    <div v-for="(stage, index) in productionStages" :key="stage" class="workflow-node" :class="{ active: stageCounts[stage] > 0 }">
      <span class="workflow-index">{{ String(index + 1).padStart(2, '0') }}</span>
      <div>
        <strong>{{ CAMPAIGN_STAGE_LABELS[stage] }}</strong>
        <span>{{ stageCounts[stage] }} 项</span>
      </div>
      <i v-if="index < productionStages.length - 1" aria-hidden="true" />
    </div>
  </section>
</template>
