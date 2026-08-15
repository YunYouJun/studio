<script setup lang="ts">
import type { CampaignWorkbenchView } from '@yunyoujun/studio-core'

interface Props {
  activeView: CampaignWorkbenchView
  counts: Record<CampaignWorkbenchView, number>
}

interface Emits {
  (event: 'select', view: CampaignWorkbenchView): void
}

interface ViewOption {
  description: string
  label: string
  number: string
  value: CampaignWorkbenchView
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const options: ViewOption[] = [
  { description: '候选池与近期队列', label: '规划', number: '01', value: 'planning' },
  { description: '脚本、录制与发布准备', label: '制作', number: '02', value: 'production' },
  { description: '已发布、复盘与归档', label: '完成', number: '03', value: 'complete' },
]
</script>

<template>
  <nav class="workbench-switcher" aria-label="宣传企划工作视图">
    <button
      v-for="option in options"
      :key="option.value"
      :aria-current="props.activeView === option.value ? 'page' : undefined"
      type="button"
      @click="emit('select', option.value)"
    >
      <span class="view-number">{{ option.number }}</span>
      <span class="view-copy">
        <strong>{{ option.label }}</strong>
        <small>{{ option.description }}</small>
      </span>
      <span class="view-count">{{ String(props.counts[option.value]).padStart(2, '0') }}</span>
    </button>
  </nav>
</template>

<style scoped>
.workbench-switcher {
  display: grid;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel-background);
  grid-template-columns: repeat(3, 1fr);
}

.workbench-switcher button {
  position: relative;
  display: grid;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border: 0;
  border-right: 1px solid var(--line);
  color: var(--ink-soft);
  background: transparent;
  cursor: pointer;
  grid-template-columns: auto minmax(0, 1fr) auto;
  text-align: left;
}

.workbench-switcher button:last-child {
  border-right: 0;
}

.workbench-switcher button::after {
  position: absolute;
  right: 14px;
  bottom: 0;
  left: 14px;
  height: 2px;
  background: transparent;
  content: '';
}

.workbench-switcher button:hover {
  color: var(--ink);
  background: var(--control-hover);
}

.workbench-switcher button:focus-visible {
  z-index: 1;
  outline: 2px solid var(--signal);
  outline-offset: -3px;
}

.workbench-switcher button[aria-current='page'] {
  color: var(--ink);
  background: linear-gradient(100deg, var(--selection-background), transparent);
}

.workbench-switcher button[aria-current='page']::after {
  background: var(--signal);
}

.view-number,
.view-count,
.view-copy small {
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace;
}

.view-number {
  align-self: start;
  color: var(--ink-faint);
  font-size: 0.5rem;
}

.view-copy {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.view-copy strong {
  font-size: 0.75rem;
}

.view-copy small {
  overflow: hidden;
  color: var(--ink-faint);
  font-size: 0.52rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.view-count {
  display: grid;
  min-width: 30px;
  height: 26px;
  place-items: center;
  border: 1px solid var(--line);
  color: var(--ink-faint);
  background: var(--surface-subtle);
  font-size: 0.56rem;
}

.workbench-switcher button[aria-current='page'] .view-count {
  border-color: rgb(var(--interactive-rgb) / 0.25);
  color: var(--signal);
  background: rgb(var(--interactive-rgb) / 0.07);
}

@media (max-width: 720px) {
  .workbench-switcher {
    grid-template-columns: 1fr;
  }

  .workbench-switcher button {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .workbench-switcher button:last-child {
    border-bottom: 0;
  }
}
</style>
