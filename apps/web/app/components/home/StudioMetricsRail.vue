<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { Rows3 } from '@lucide/vue'

interface Props {
  metrics: WorkbenchSnapshot['metrics']
}

const props = defineProps<Props>()
</script>

<template>
  <section class="studio-metrics" aria-label="工作台指标">
    <div class="metric-item" data-metric="candidate">
      <span>Candidates</span>
      <strong>{{ String(props.metrics.candidateCampaigns).padStart(2, '0') }}</strong>
      <p>候选企划</p>
    </div>
    <div class="metric-item" data-metric="queued">
      <span>Queued</span>
      <strong>{{ String(props.metrics.queuedCampaigns).padStart(2, '0') }}</strong>
      <p>近期承诺</p>
    </div>
    <div class="metric-item" data-metric="active">
      <span>Active</span>
      <strong>{{ String(props.metrics.activeCampaigns).padStart(2, '0') }}</strong>
      <p>正在推进</p>
    </div>
    <div class="metric-context">
      <span class="metric-context-icon"><Rows3 :size="17" /></span>
      <div>
        <strong>一份事实源贯穿全流程</strong>
        <p>Skill 生成动作与回执；素材留在 Drive；平台发布始终保留人工确认。</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.studio-metrics {
  display: grid;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel-background);
  grid-template-columns: repeat(3, 126px) minmax(280px, 1fr);
}

.metric-item {
  min-height: 94px;
  padding: 15px 18px;
  border-right: 1px solid var(--line);
}

.metric-item > span {
  color: var(--ink-faint);
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace;
  font-size: 0.49rem;
  text-transform: uppercase;
  letter-spacing: 0.11em;
}

.metric-item strong {
  display: inline-block;
  margin-top: 10px;
  color: var(--ink);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 1.55rem;
  font-weight: 500;
  line-height: 1;
}

.metric-item[data-metric='candidate'] strong {
  color: var(--draft);
}

.metric-item[data-metric='queued'] strong {
  color: var(--warning);
}

.metric-item[data-metric='active'] strong {
  color: var(--info);
}

.metric-item p,
.metric-context p {
  margin: 5px 0 0;
  color: var(--ink-soft);
  font-size: 0.62rem;
}

.metric-context {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 15px 18px;
}

.metric-context-icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: none;
  place-items: center;
  border: 1px solid rgb(var(--interactive-rgb) / 0.22);
  color: var(--signal);
  background: rgb(var(--interactive-rgb) / 0.065);
}

.metric-context strong {
  color: var(--ink);
  font-size: 0.7rem;
  font-weight: 600;
}

.metric-context p {
  max-width: 650px;
  line-height: 1.6;
}

@media (max-width: 980px) {
  .studio-metrics {
    grid-template-columns: repeat(3, 1fr);
  }

  .metric-context {
    border-top: 1px solid var(--line);
    grid-column: 1 / -1;
  }
}

@media (max-width: 720px) {
  .metric-item {
    min-height: 80px;
    padding: 12px;
  }

  .metric-item strong {
    font-size: 1.25rem;
  }

  .metric-item p {
    font-size: 0.55rem;
  }

  .metric-context {
    align-items: flex-start;
    padding: 14px;
  }
}
</style>
