<script setup lang="ts">
import type { WorkbenchSnapshot } from '@yunyoujun/studio-core'
import { Cloud, Plus, RefreshCw } from '@lucide/vue'
import { computed, onMounted, shallowRef } from 'vue'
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
const mounted = shallowRef(false)
const pending = computed(() => mounted.value && props.pending)
onMounted(() => {
  mounted.value = true
})
</script>

<template>
  <header class="command-header ui-panel">
    <div class="command-copy">
      <div class="command-kicker">
        <span class="command-signal" />
        <span>YunYouJun Studio</span>
      </div>
      <h1>创作控制台</h1>
      <p>从候选想法到平台发布，让每次 AI 生成都有来源、状态与人工确认。</p>
    </div>

    <div class="command-side">
      <Toolbar class="command-actions" aria-label="工作台操作" loop>
        <div class="command-sync" :data-ready="props.sync?.ready">
          <Cloud :size="17" />
          <div>
            <strong>{{ props.sync?.driver === 'cloudbase' ? '云端已同步' : '本地工作台' }}</strong>
            <span>{{ pending ? '正在同步…' : '创作空间' }}</span>
          </div>
        </div>
        <ToolbarSeparator />
        <ToolbarButton variant="outline" size="icon" aria-label="刷新工作台" :disabled="pending" @click="emit('refresh')">
          <RefreshCw :class="{ spinning: pending }" :size="17" />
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
  min-height: 136px;
  overflow: hidden;
  align-items: center;
  gap: 24px;
  padding: var(--space-6);
  isolation: isolate;
  grid-template-columns: minmax(0, 1fr) auto;
}

.command-copy {
  position: relative;
  max-width: 660px;
}

.command-kicker,
.command-guardrails,
.command-sync span {
  font-family: var(--font-mono);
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
  margin: 10px 0 0;
  font-family: var(--font-mono);
  font-size: clamp(1.6rem, 3vw, 2rem);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.2;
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
  border-radius: var(--radius-control);
  background: var(--panel-background);
  box-shadow: var(--shadow-control);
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
  font-family: var(--font-mono);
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
