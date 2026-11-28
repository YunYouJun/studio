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
  min-height: 50px;
  align-items: stretch;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--panel-background);
}

:deep(.workbench-switcher.ui-tabs-list) {
  display: grid;
  width: 100%;
  flex: 1;
  overflow: visible;
  padding: 0;
  border: 0;
  background: transparent;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

:deep(.workbench-view-trigger.ui-tabs-trigger) {
  display: flex;
  min-width: 0;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 18px;
  border: 0;
  border-right: 1px solid var(--line);
  border-radius: 0;
  color: var(--ink-soft);
  background: transparent;
  box-shadow: none;
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  text-align: left;
  transition: color 110ms ease, background-color 110ms ease, box-shadow 110ms ease;
}

:deep(.workbench-view-trigger.ui-tabs-trigger:last-child) {
  border-right: 0;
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
  min-width: 28px;
  height: 22px;
  padding: 0 6px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 3px;
  color: var(--ink-faint);
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

:deep(.workbench-view-trigger.ui-tabs-trigger[data-state='active']) .view-count {
  border-color: rgb(var(--view-rgb) / 0.3);
  color: var(--view-color);
  background: rgb(var(--view-rgb) / 0.08);
}

@media (max-width: 720px) {
  :deep(.workbench-view-trigger.ui-tabs-trigger) {
    min-height: 46px;
    padding-inline: 12px;
  }
}
</style>
