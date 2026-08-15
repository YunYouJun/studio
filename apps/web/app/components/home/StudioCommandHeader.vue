<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { Cloud, Plus, RefreshCw } from '@lucide/vue'
import InteractiveGridPattern from '../inspira/InteractiveGridPattern.vue'
import { Toolbar, ToolbarButton, ToolbarSeparator } from '../ui/toolbar'

interface Props {
  pending: boolean
  sync?: WorkbenchSnapshot['sync']
}

interface Emits {
  (event: 'create'): void
  (event: 'refresh'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
</script>

<template>
  <header class="command-header">
    <InteractiveGridPattern :columns="20" :rows="6" :square-size="46" />
    <div class="command-glow" aria-hidden="true" />

    <div class="command-copy">
      <div class="command-kicker">
        <span class="command-signal" />
        <span>Creator operations / online</span>
      </div>
      <h1>创作控制台</h1>
      <p>从候选想法到平台发布，让每次 AI 生成都有来源、状态与人工确认。</p>
    </div>

    <div class="command-side">
      <Toolbar class="command-actions" aria-label="工作台操作" loop>
        <div class="command-sync" :data-ready="props.sync?.ready">
          <Cloud :size="17" />
          <div>
            <strong>{{ props.sync?.driver === 'cloudbase' ? 'CloudBase synced' : 'Local preview' }}</strong>
            <span>{{ props.sync?.collection ?? 'studio_campaigns' }}</span>
          </div>
        </div>
        <ToolbarSeparator />
        <ToolbarButton variant="outline" size="icon" aria-label="刷新工作台" :disabled="props.pending" @click="emit('refresh')">
          <RefreshCw :class="{ spinning: props.pending }" :size="17" />
        </ToolbarButton>
        <ToolbarButton @click="emit('create')">
          <Plus :size="17" />
          添加宣传企划
        </ToolbarButton>
      </Toolbar>

      <div class="command-guardrails" aria-label="Studio 工作原则">
        <span><i />Source bound</span>
        <span><i />Approval gated</span>
        <span><i />Receipt logged</span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.command-header {
  position: relative;
  display: grid;
  min-height: 184px;
  overflow: hidden;
  align-items: end;
  gap: 24px;
  padding: clamp(22px, 3vw, 34px);
  border: 1px solid var(--line);
  border-radius: 10px;
  background:
    linear-gradient(105deg, var(--panel-background) 0%, var(--panel-background) 48%, rgb(var(--interactive-rgb) / 0.055) 100%),
    var(--surface);
  isolation: isolate;
  grid-template-columns: minmax(0, 1fr) auto;
}

.command-header::after {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: linear-gradient(90deg, var(--surface) 0%, transparent 55%);
  content: '';
  pointer-events: none;
}

.command-header :deep(.interactive-grid-pattern) {
  z-index: -2;
  width: 68%;
  margin-left: auto;
  mask-image: linear-gradient(90deg, transparent, #000 24%, #000 100%);
  opacity: 0.9;
}

.command-glow {
  position: absolute;
  z-index: -1;
  top: -120px;
  right: -80px;
  width: 430px;
  height: 330px;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(var(--interactive-rgb) / 0.13), transparent 67%);
  pointer-events: none;
}

.command-copy {
  position: relative;
  max-width: 660px;
}

.command-kicker,
.command-guardrails,
.command-sync span {
  font-family: 'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace;
  text-transform: uppercase;
  letter-spacing: 0.11em;
}

.command-kicker {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--ink-faint);
  font-size: 0.54rem;
}

.command-signal {
  width: 7px;
  height: 7px;
  border: 1px solid rgb(var(--interactive-rgb) / 0.45);
  background: var(--signal);
  box-shadow: 0 0 0 4px rgb(var(--interactive-rgb) / 0.08);
}

.command-copy h1 {
  margin: 18px 0 0;
  font-family: 'IBM Plex Mono', 'PingFang SC', monospace;
  font-size: clamp(2rem, 4vw, 3.45rem);
  font-weight: 560;
  letter-spacing: -0.075em;
  line-height: 0.96;
}

.command-copy p {
  max-width: 550px;
  margin: 16px 0 0;
  color: var(--ink-soft);
  font-size: 0.78rem;
  line-height: 1.7;
}

.command-side {
  position: relative;
  display: grid;
  min-width: min(100%, 390px);
  justify-items: end;
  gap: 15px;
}

.command-actions {
  padding: 5px;
  border: 1px solid var(--line-strong);
  border-radius: 7px;
  background: var(--panel-background);
  box-shadow: 0 12px 30px rgb(0 0 0 / 0.08);
  backdrop-filter: blur(12px);
}

.command-sync {
  display: flex;
  min-width: 170px;
  align-items: center;
  gap: 10px;
  padding: 5px 8px;
  color: var(--success);
}

.command-sync div {
  display: grid;
  gap: 2px;
}

.command-sync strong {
  color: var(--ink);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.62rem;
  font-weight: 520;
}

.command-sync span {
  color: var(--ink-faint);
  font-size: 0.46rem;
}

.command-guardrails {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px 14px;
  color: var(--ink-faint);
  font-size: 0.47rem;
}

.command-guardrails span {
  display: flex;
  align-items: center;
  gap: 6px;
}

.command-guardrails i {
  width: 4px;
  height: 4px;
  background: var(--signal);
}

.spinning {
  animation: command-spin 700ms linear infinite;
}

@keyframes command-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 980px) {
  .command-header {
    align-items: start;
    grid-template-columns: 1fr;
  }

  .command-side {
    width: 100%;
    justify-items: start;
  }

  .command-guardrails {
    justify-content: flex-start;
  }
}

@media (max-width: 720px) {
  .command-header {
    min-height: 0;
    padding: 20px;
  }

  .command-header :deep(.interactive-grid-pattern) {
    width: 100%;
    opacity: 0.55;
  }

  .command-copy h1 {
    font-size: 2rem;
  }

  .command-actions {
    width: 100%;
    flex-wrap: wrap;
  }

  .command-sync {
    min-width: 0;
    flex: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinning {
    animation: none;
  }
}
</style>
