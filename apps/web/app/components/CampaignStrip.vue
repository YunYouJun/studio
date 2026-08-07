<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import {
  CAMPAIGN_STAGE_LABELS,
  CAMPAIGN_STAGES,
  getCampaignProgress,
} from '@yunyoujun/studio-core'
import PlatformLabel from './PlatformLabel.vue'
import StatusPill from './StatusPill.vue'

interface Props {
  campaign: Campaign
  index: number
}

const props = defineProps<Props>()

function hasReachedStage(stageIndex: number): boolean {
  return CAMPAIGN_STAGES.indexOf(props.campaign.stage) >= stageIndex
}
</script>

<template>
  <article :id="`campaign-${props.campaign.id}`" class="campaign-strip">
    <div class="strip-index" aria-hidden="true">
      {{ String(props.index + 1).padStart(2, '0') }}
    </div>

    <div class="strip-body">
      <div class="strip-title-row">
        <div>
          <div class="strip-kicker">
            <StatusPill :stage="props.campaign.stage" />
            <span>{{ props.campaign.assets.length }} 个素材</span>
          </div>
          <h2>{{ props.campaign.title }}</h2>
          <p class="strip-summary">
            {{ props.campaign.summary }}
          </p>
        </div>
        <a class="project-link focus-ring" :href="props.campaign.projectUrl" rel="noreferrer" target="_blank">
          查看项目
          <span aria-hidden="true">↗</span>
        </a>
      </div>

      <div class="next-action">
        <span class="utility-label">Next move</span>
        <strong>{{ props.campaign.nextAction }}</strong>
      </div>

      <div class="strip-foot">
        <div class="platform-list" aria-label="目标平台">
          <span v-for="platform in props.campaign.targetPlatforms" :key="platform">
            <PlatformLabel :platform="platform" />
          </span>
        </div>
        <span class="updated-at">
          {{ new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Shanghai' }).format(new Date(props.campaign.updatedAt)) }} 更新
        </span>
      </div>
    </div>

    <div class="stage-runway" :aria-label="`进度 ${getCampaignProgress(props.campaign.stage)}%`">
      <span class="runway-line" />
      <div
        v-for="(stage, stageIndex) in CAMPAIGN_STAGES"
        :key="stage"
        class="runway-stop"
        :class="{ reached: hasReachedStage(stageIndex), current: stage === props.campaign.stage }"
      >
        <span class="runway-node" />
        <span>{{ CAMPAIGN_STAGE_LABELS[stage] }}</span>
      </div>
    </div>
  </article>
</template>
