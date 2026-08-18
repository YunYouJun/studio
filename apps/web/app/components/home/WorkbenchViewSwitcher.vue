<script setup lang="ts">
import type { CampaignWorkbenchView } from '@yunyoujun/studio-core'
import { TabsList, TabsTrigger } from '../ui/tabs'

interface Props {
  counts: Record<CampaignWorkbenchView, number>
}

interface ViewOption {
  description: string
  label: string
  value: CampaignWorkbenchView
}

const props = defineProps<Props>()
const options: ViewOption[] = [
  { description: '候选池与近期队列', label: '规划', value: 'planning' },
  { description: '脚本、录制与发布准备', label: '制作', value: 'production' },
  { description: '已发布、复盘与归档', label: '完成', value: 'complete' },
]
</script>

<template>
  <div class="workbench-view-bar">
    <div class="workbench-view-context">
      <span>Campaign pipeline</span>
      <strong>按阶段查看企划</strong>
    </div>

    <TabsList class="workbench-switcher" aria-label="宣传企划工作阶段">
      <TabsTrigger
        v-for="option in options"
        :key="option.value"
        class="workbench-view-trigger"
        :data-view="option.value"
        :value="option.value"
        :aria-label="`${option.label}，${option.description}，${props.counts[option.value]} 项`"
        :title="option.description"
      >
        <span class="view-label">{{ option.label }}</span>
        <span class="view-count" aria-hidden="true">{{ String(props.counts[option.value]).padStart(2, '0') }}</span>
      </TabsTrigger>
    </TabsList>
  </div>
</template>

<style scoped>
.workbench-view-bar {
  display: flex;
  min-height: 54px;
  align-items: stretch;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--panel-background);
}

.workbench-view-context {
  display: grid;
  min-width: 190px;
  flex: 1;
  align-content: center;
  gap: 3px;
  padding: 0 16px;
}

.workbench-view-context span {
  color: var(--signal);
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace;
  font-size: 0.48rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.11em;
}

.workbench-view-context strong {
  color: var(--ink-soft);
  font-size: 0.7rem;
  font-weight: 600;
}

:deep(.workbench-switcher.ui-tabs-list) {
  display: grid;
  width: min(520px, 52%);
  flex: none;
  overflow: visible;
  padding: 0;
  border: 0;
  background: transparent;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

:deep(.workbench-view-trigger.ui-tabs-trigger) {
  display: flex;
  min-width: 0;
  min-height: 52px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 15px;
  border: 0;
  border-left: 1px solid var(--line);
  border-radius: 0;
  color: var(--ink-soft);
  background: transparent;
  box-shadow: none;
  font-family: 'IBM Plex Sans', 'PingFang SC', sans-serif;
  font-size: 0.72rem;
  text-align: left;
  transition: color 110ms ease, background-color 110ms ease, box-shadow 110ms ease;
}

:deep(.workbench-view-trigger.ui-tabs-trigger::after) {
  right: 13px;
  left: 13px;
}

:deep(.workbench-view-trigger.ui-tabs-trigger:not([data-state='active']):hover),
:deep(.workbench-view-trigger.ui-tabs-trigger:focus-visible) {
  color: var(--ink);
  background: var(--control-hover);
}

:deep(.workbench-view-trigger.ui-tabs-trigger:focus-visible) {
  outline: none;
  box-shadow: inset 0 -3px 0 var(--signal);
}

:deep(.workbench-view-trigger.ui-tabs-trigger[data-state='active']) {
  color: var(--ink);
  background: linear-gradient(180deg, rgb(var(--view-rgb) / 0.08), transparent);
  box-shadow: inset 0 -2px 0 var(--view-color);
}

:deep(.workbench-view-trigger[data-view='planning']) {
  --view-color: var(--draft);
  --view-rgb: var(--draft-rgb);
}

:deep(.workbench-view-trigger[data-view='production']) {
  --view-color: var(--info);
  --view-rgb: var(--info-rgb);
}

:deep(.workbench-view-trigger[data-view='complete']) {
  --view-color: var(--success);
  --view-rgb: var(--success-rgb);
}

.view-label {
  font-weight: 650;
}

.view-count {
  display: grid;
  min-width: 27px;
  height: 22px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 3px;
  color: var(--ink-faint);
  background: var(--surface-subtle);
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace;
  font-size: 0.52rem;
}

:deep(.workbench-view-trigger.ui-tabs-trigger[data-state='active']) .view-count {
  border-color: rgb(var(--view-rgb) / 0.3);
  color: var(--view-color);
  background: rgb(var(--view-rgb) / 0.08);
}

@media (max-width: 720px) {
  .workbench-view-bar {
    display: block;
  }

  .workbench-view-context {
    min-height: 42px;
    align-items: center;
    border-bottom: 1px solid var(--line);
    grid-template-columns: auto 1fr;
  }

  .workbench-view-context strong {
    text-align: right;
  }

  :deep(.workbench-switcher.ui-tabs-list) {
    width: 100%;
  }

  :deep(.workbench-view-trigger.ui-tabs-trigger) {
    min-height: 48px;
    padding-inline: 11px;
  }
}
</style>
