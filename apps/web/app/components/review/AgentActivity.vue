<script setup lang="ts">
import type { AgentCall } from '../../../shared/agent'
import { Check, ChevronRight, Copy, RefreshCw, Search } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, onMounted, onUnmounted, shallowRef } from '#imports'
import { agentCommands } from '../../../shared/agent'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

const props = defineProps<{ projectId?: string }>()
const calls = shallowRef<AgentCall[]>([])
const mode = shallowRef<'calls' | 'commands'>(props.projectId ? 'calls' : 'commands')
const filter = shallowRef('全部')
const query = shallowRef('')
const error = shallowRef('')
const busy = shallowRef(false)
const copied = shallowRef('')
const stateLabel = { ok: '成功', blocked: '已阻塞', failed: '失败', running: '执行中', interrupted: '中断' }
const tools = computed(() => agentCommands.map(entry => ({
  ...entry,
  command: entry.command.replace('<projectId>', props.projectId || '<projectId>'),
})))
function matches(kind: string, text: string, hasSteps = false) {
  return (filter.value === '全部' || filter.value === kind || (filter.value === 'CLI' && hasSteps)) && text.toLowerCase().includes(query.value.toLowerCase().trim())
}
const filteredCalls = computed(() => calls.value.filter(c => matches(c.source, [c.command, c.detail, c.steps?.map(s => s.command).join(' ')].join(' '), !!c.steps?.length)))
const filteredTools = computed(() => tools.value.filter(c => matches(c.type, `${c.command} ${c.description}`)))
function select(next: 'commands' | 'calls') {
  mode.value = next
  query.value = ''
  filter.value = '全部'
}
function time(value: string) {
  return new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}
function elapsed(ms: number) {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`
}
async function update() {
  if (!props.projectId || busy.value)
    return
  busy.value = true
  try {
    const response = await $fetch<{ calls: AgentCall[] }>('/api/agent/trace', { query: { projectId: props.projectId } })
    calls.value = response.calls
    error.value = ''
  }
  catch { error.value = '读取轨迹失败，请刷新重试。' }
  finally { busy.value = false }
}
async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    copied.value = value
  }
  catch { error.value = '复制失败，请手动选择命令。' }
}
let timer: ReturnType<typeof setInterval>
onMounted(() => {
  void update()
  timer = setInterval(() => {
    if (!document.hidden && mode.value === 'calls')
      void update()
  }, 5000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <aside class="activity" aria-label="Agent 调用和可用工具">
    <header>
      <button class="focus-ring" :aria-pressed="mode === 'calls'" @click="select('calls')">
        调用轨迹 <small>{{ calls.length }}</small>
      </button>
      <button class="focus-ring" :aria-pressed="mode === 'commands'" @click="select('commands')">
        命令目录 <small>{{ tools.length }}</small>
      </button>
      <Button size="icon" variant="ghost" aria-label="刷新调用轨迹" :disabled="busy || !projectId" @click="update">
        <RefreshCw :size="14" />
      </Button>
    </header>
    <div class="controls">
      <div role="group" aria-label="按来源筛选">
        <button v-for="value in ['全部', 'MCP', 'CLI']" :key="value" class="focus-ring" :aria-pressed="filter === value" @click="filter = value">
          {{ value }}
        </button>
      </div>
      <label><Search :size="14" /><Input v-model="query" :aria-label="mode === 'calls' ? '搜索轨迹' : '搜索命令'" :placeholder="mode === 'calls' ? '搜索轨迹' : '搜索命令'" /></label>
    </div>
    <p v-if="error" role="alert">
      {{ error }}
    </p>
    <div v-if="mode === 'calls'" class="rows">
      <p v-if="!filteredCalls.length">
        {{ calls.length ? '没有匹配的调用。' : busy ? '正在读取…' : '还没有调用记录。可在命令目录查看可用工具。' }}
      </p>
      <details v-for="call in filteredCalls" :key="call.id" class="entry" :open="filter === 'CLI' && !!call.steps?.length">
        <summary>
          <div class="line">
            <span class="kind">{{ call.source }}</span><time>{{ time(call.startedAt) }}</time><time v-if="call.durationMs != null">{{ elapsed(call.durationMs) }}</time><span class="result" :data-status="call.status">{{ stateLabel[call.status] }}</span>
          </div>
          <div class="line">
            <code>{{ call.command }}</code><small v-if="call.steps?.length">{{ call.steps.length }} 次 CLI</small><ChevronRight :size="14" />
          </div>
          <small v-if="call.detail">{{ call.detail }}</small>
        </summary>
        <div class="more">
          <span>{{ call.projectId || '工作区' }} {{ call.campaignId }} · {{ call.id.slice(0, 8) }}</span>
          <div v-for="(step, index) in call.steps" :key="index" class="line">
            <span :data-status="step.ok ? 'ok' : 'failed'">{{ step.ok ? '✓' : '×' }}</span>
            <code>{{ step.command }}</code><time>{{ elapsed(step.durationMs) }}</time>
          </div>
        </div>
      </details>
    </div>
    <div v-else class="rows">
      <p v-if="!filteredTools.length">
        没有匹配的命令。
      </p>
      <article v-for="entry in filteredTools" :key="entry.command" class="entry">
        <div class="line">
          <span class="kind">{{ entry.type }}</span><span v-if="entry.write" data-status="blocked">写入</span><small>{{ entry.description }}</small>
        </div>
        <div class="line">
          <code>{{ entry.command }}</code>
          <Button variant="ghost" size="icon" :aria-label="`复制 ${entry.command}`" @click="copy(entry.command)">
            <Check v-if="copied === entry.command" :size="14" /><Copy v-else :size="14" />
          </Button>
        </div>
      </article>
    </div>
    <footer>{{ mode === 'calls' ? '项目及工作区记录 · 每 5 秒刷新 · 隐藏敏感参数' : '复制命令或工具名，在本机终端或 Agent 中使用' }}</footer>
  </aside>
</template>

<style scoped>
.activity { display: flex; flex-direction: column; height: calc(var(--viewer-height) + 190px); min-width: 0; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--surface); font-size: var(--text-sm); overflow: hidden; }
header, .controls, .line, .controls div { display: flex; align-items: center; gap: 10px; }
header { padding: 0 16px; border-bottom: 1px solid var(--line); gap: 20px; }
button:not([data-slot]) { cursor: pointer; color: var(--ink-soft); background: transparent; border: 0; }
header button:not([data-slot]) { padding: 15px 0; font-weight: 600; border-bottom: 2px solid transparent; }
header button[aria-pressed=true] { color: var(--interactive); border-color: currentColor; }
small, time, footer, p, .more { font-size: var(--text-xs); color: var(--ink-soft); }
time { font-variant-numeric: tabular-nums; }
.controls, footer { padding: 12px 16px; }
.controls div { gap: 0; background: var(--surface-subtle); border-radius: var(--radius-sm); padding: 3px; }
.controls button { white-space: nowrap; padding: 6px 10px; border-radius: 6px; font-size: var(--text-xs); }
.controls button[aria-pressed=true] { background: var(--surface-raised); color: var(--ink); box-shadow: 0 1px 3px #0001; }
.controls label { flex: 1; position: relative; min-width: 0; }
.controls input { padding-left: 30px; width: 100%; height: 32px; font-size: var(--text-xs); }
.controls svg { position: absolute; top: 9px; left: 10px; color: var(--ink-faint); }
.rows { flex: 1; overflow-y: auto; scrollbar-width: thin; }
footer, .entry { border-top: 1px solid var(--line); }
article, summary, .more, p { padding: 13px 16px; display: grid; gap: 8px; }
summary { list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary:hover { background: var(--control-hover); }
.kind { font: 600 11px var(--font-mono); color: var(--interactive); background: var(--selection-background); padding: 3px 6px; border-radius: 5px; }
.line svg, .line button, header button:last-child, .result, .more time { margin-left: auto; flex-shrink: 0; }
details[open] summary svg { transform: rotate(90deg); }
.result { font-size: var(--text-xs); }
[data-status=ok] { color: var(--success); }
[data-status=failed] { color: var(--danger); }
[data-status=blocked], [data-status=interrupted] { color: var(--warning); }
code, small { overflow-wrap: anywhere; }
code { font-family: var(--font-mono); }
.more { background: var(--surface-subtle); }
article .line button { width: 26px; height: 26px; }
@media (max-width: 950px) { .activity { height: 560px; } }
</style>
