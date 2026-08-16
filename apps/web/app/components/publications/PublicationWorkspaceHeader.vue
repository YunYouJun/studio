<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { ArrowUpRight, ListOrdered, ShieldCheck } from '@lucide/vue'
import { Button } from '../ui/button'

interface Props {
  campaign: Campaign
  campaigns: Campaign[]
  pendingReviewCount: number
  publicationQueueLabel?: string
}

interface Emits {
  changeCampaign: [campaignId: string]
  editQueue: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

function selectCampaign(event: Event): void {
  emit('changeCampaign', (event.target as HTMLSelectElement).value)
}
</script>

<template>
  <header class="publication-command-head">
    <div class="publication-command-intro">
      <span class="utility-label">Approval-gated publishing</span>
      <div class="publication-command-title">
        <h1>发布审批</h1>
        <span><ShieldCheck :size="13" />人工确认开启</span>
      </div>
      <p>AI 准备，你确认发布。</p>
    </div>

    <label class="publication-campaign-picker">
      <span class="utility-label">Campaign source</span>
      <select class="ui-select focus-ring" :value="props.campaign.id" @change="selectCampaign">
        <option v-for="candidate in props.campaigns" :key="candidate.id" :value="candidate.id">
          {{ candidate.title }} · REV {{ candidate.revision }}
        </option>
      </select>
    </label>

    <div class="publication-review-count" aria-label="待复核发布包数量">
      <strong>{{ String(props.pendingReviewCount).padStart(2, '0') }}</strong>
      <span>待复核发布包</span>
      <small>内容或素材变化后需重新批准 · 30 分钟有效</small>
    </div>

    <div class="publication-source-summary">
      <p>{{ props.campaign.summary }}</p>
      <div>
        <span v-if="props.publicationQueueLabel" class="utility-label">队列：{{ props.publicationQueueLabel }}</span>
        <Button size="sm" variant="outline" @click="emit('editQueue')">
          <ListOrdered :size="13" />调整发布队列
        </Button>
        <a :href="props.campaign.projectUrl" rel="noreferrer" target="_blank">
          核对事实来源 <ArrowUpRight :size="13" />
        </a>
      </div>
    </div>
  </header>
</template>

<style scoped>
.publication-command-head {
  display: grid;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--surface);
  grid-template-columns: minmax(210px, 0.62fr) minmax(320px, 1.2fr) minmax(190px, 0.52fr);
}

.publication-command-intro,
.publication-campaign-picker,
.publication-review-count {
  min-width: 0;
  padding: 18px 20px;
}

.publication-command-intro,
.publication-campaign-picker {
  border-right: 1px solid var(--line);
}

.publication-command-intro {
  display: grid;
  align-content: center;
  gap: 6px;
  border-left: 3px solid var(--signal);
}

.publication-command-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.publication-command-title h1 {
  margin: 0;
  font-family: 'IBM Plex Mono', 'PingFang SC', monospace;
  font-size: 1.35rem;
  letter-spacing: -0.04em;
  line-height: 1.1;
}

.publication-command-title span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border: 1px solid rgb(var(--interactive-rgb) / 0.28);
  border-radius: 999px;
  color: var(--signal);
  background: rgb(var(--interactive-rgb) / 0.05);
  font-size: 0.55rem;
  font-weight: 700;
}

.publication-command-intro p,
.publication-source-summary p {
  margin: 0;
}

.publication-command-intro p {
  color: var(--ink-soft);
  font-size: 0.68rem;
}

.publication-campaign-picker {
  display: grid;
  align-content: center;
  gap: 8px;
}

.publication-review-count {
  display: grid;
  align-content: center;
  grid-template-columns: auto 1fr;
  column-gap: 9px;
}

.publication-review-count strong {
  color: var(--signal);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 1.65rem;
  line-height: 1;
  grid-row: 1 / span 2;
}

.publication-review-count span {
  align-self: end;
  font-size: 0.67rem;
  font-weight: 750;
}

.publication-review-count small {
  align-self: start;
  color: var(--ink-faint);
  font-size: 0.54rem;
  line-height: 1.4;
}

.publication-source-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  min-width: 0;
  padding: 11px 20px 12px 23px;
  border-top: 1px solid var(--line);
  background: var(--surface-subtle);
  grid-column: 1 / -1;
}

.publication-source-summary p {
  overflow: hidden;
  color: var(--ink-soft);
  font-size: 0.67rem;
  line-height: 1.55;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.publication-source-summary div {
  display: flex;
  align-items: center;
  flex: none;
  gap: 14px;
}

.publication-source-summary a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--signal);
  font-size: 0.61rem;
}

@media (max-width: 980px) {
  .publication-command-head {
    grid-template-columns: minmax(200px, 0.7fr) minmax(300px, 1.3fr);
  }

  .publication-campaign-picker {
    border-right: 0;
  }

  .publication-review-count {
    border-top: 1px solid var(--line);
    border-right: 1px solid var(--line);
  }

  .publication-source-summary {
    grid-column: 2;
  }
}

@media (max-width: 720px) {
  .publication-command-head {
    grid-template-columns: 1fr;
  }

  .publication-command-intro,
  .publication-campaign-picker,
  .publication-review-count {
    padding: 15px 16px;
    border-right: 0;
  }

  .publication-campaign-picker,
  .publication-review-count,
  .publication-source-summary {
    border-top: 1px solid var(--line);
  }

  .publication-source-summary {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
    padding: 12px 16px;
    grid-column: 1;
  }

  .publication-source-summary p {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
  }

  .publication-source-summary div {
    align-items: flex-start;
    flex-direction: column;
    gap: 7px;
  }
}
</style>
