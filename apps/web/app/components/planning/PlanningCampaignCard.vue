<script setup lang="ts">
import type { Campaign, ContentSeries, StudioProject } from '@yunyoujun/studio-core'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ExternalLink,
  GripVertical,
  ListEnd,
  Pencil,
  Play,
  Undo2,
} from '@lucide/vue'
import { Button } from '../ui/button'

interface Props {
  campaign: Campaign
  canMoveDown?: boolean
  canMoveUp?: boolean
  draggable?: boolean
  mode: 'candidate' | 'queued'
  position?: number
  project?: StudioProject
  series?: ContentSeries
}

interface Emits {
  (event: 'archive'): void
  (event: 'dragStart', value: DragEvent): void
  (event: 'edit'): void
  (event: 'enqueue'): void
  (event: 'moveDown'): void
  (event: 'moveUp'): void
  (event: 'start'): void
  (event: 'withdraw'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

function formatTargetDate(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(`${value}T00:00:00+08:00`))
}
</script>

<template>
  <article
    class="planning-card"
    :class="{ 'planning-card--queued': props.mode === 'queued' }"
    :data-planning-mode="props.mode"
    :draggable="props.draggable"
    @dragstart="emit('dragStart', $event)"
  >
    <header class="planning-card-head">
      <span v-if="props.mode === 'queued'" class="planning-position">
        <GripVertical :size="15" />{{ String(props.position ?? 0).padStart(2, '0') }}
      </span>
      <span v-else class="planning-state">CANDIDATE</span>
      <span v-if="props.campaign.targetDate" class="planning-date">
        <CalendarDays :size="13" />{{ formatTargetDate(props.campaign.targetDate) }}
      </span>
    </header>

    <div class="planning-card-body">
      <p class="planning-project">
        {{ props.project?.title ?? '关联项目' }}
        <span v-if="props.series">/ {{ props.series.title }} · 期数待定</span>
      </p>
      <h3>{{ props.campaign.title }}</h3>
      <p class="planning-reason">
        {{ props.campaign.promotionReason }}
      </p>
    </div>

    <footer class="planning-card-actions">
      <a :href="props.campaign.projectUrl" rel="noreferrer" target="_blank" title="打开项目">
        <ExternalLink :size="15" /><span>项目</span>
      </a>
      <Button size="sm" variant="ghost" title="编辑企划" @click="emit('edit')">
        <Pencil :size="14" /><span>编辑</span>
      </Button>
      <template v-if="props.mode === 'candidate'">
        <Button size="sm" variant="outline" @click="emit('enqueue')">
          <ListEnd :size="14" />入队
        </Button>
      </template>
      <template v-else>
        <Button size="sm" variant="ghost" :disabled="!props.canMoveUp" title="上移" @click="emit('moveUp')">
          <ArrowUp :size="14" />
        </Button>
        <Button size="sm" variant="ghost" :disabled="!props.canMoveDown" title="下移" @click="emit('moveDown')">
          <ArrowDown :size="14" />
        </Button>
        <Button size="sm" variant="outline" @click="emit('withdraw')">
          <Undo2 :size="14" />撤回
        </Button>
      </template>
      <Button size="sm" @click="emit('start')">
        <Play :size="14" />开始
      </Button>
      <Button size="sm" variant="ghost" title="归档" @click="emit('archive')">
        <Archive :size="14" />
      </Button>
    </footer>
  </article>
</template>

<style scoped>
.planning-card {
  display: grid;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--panel-background);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.025);
}

.planning-card[data-planning-mode='candidate'] {
  border-left: 2px solid var(--draft);
}

.planning-card[draggable="true"] {
  cursor: grab;
}

.planning-card--queued {
  border-left: 2px solid var(--warning);
}

.planning-card-head,
.planning-card-actions,
.planning-position,
.planning-date,
.planning-card-actions a {
  display: flex;
  align-items: center;
}

.planning-card-head {
  justify-content: space-between;
  gap: 12px;
}

.planning-position,
.planning-state,
.planning-date {
  color: var(--ink-faint);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.55rem;
}

.planning-state {
  color: var(--draft);
}

.planning-card--queued .planning-position {
  color: var(--warning);
}

.planning-position,
.planning-date {
  gap: 5px;
}

.planning-card-body h3,
.planning-card-body p {
  margin: 0;
}

.planning-project {
  color: var(--interactive);
  font-size: 0.58rem;
}

.planning-card-body h3 {
  margin-top: 7px;
  color: var(--ink);
  font-size: 0.88rem;
  line-height: 1.35;
}

.planning-reason {
  margin-top: 8px !important;
  color: var(--ink-soft);
  font-size: 0.66rem;
  line-height: 1.65;
}

.planning-card-actions {
  flex-wrap: wrap;
  gap: 5px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.planning-card-actions a {
  gap: 5px;
  padding: 6px 8px;
  color: var(--ink-soft);
  font-size: 0.6rem;
}

@media (max-width: 620px) {
  .planning-card-actions span {
    display: none;
  }
}
</style>
