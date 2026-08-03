<script setup lang="ts">
import type { CampaignStage } from '@yunyoujun/studio-core'
import { CAMPAIGN_STAGE_LABELS } from '@yunyoujun/studio-core'

interface Props {
  stage: CampaignStage
}

const props = defineProps<Props>()
</script>

<template>
  <span class="status-pill" :data-stage="props.stage">
    <span class="status-dot" />
    {{ CAMPAIGN_STAGE_LABELS[props.stage] }}
  </span>
</template>
