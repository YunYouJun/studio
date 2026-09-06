<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { Bot, CircleStop, Play, RefreshCw, Trash2, TriangleAlert } from '@lucide/vue'
import { computed, reactive, shallowRef, watch } from '#imports'
import { useLocalCodexCampaign } from '../../composables/useLocalCodexCampaign'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'

interface Props {
  campaign: Campaign
}

const props = defineProps<Props>()
const campaignId = computed(() => props.campaign.id)
const instruction = shallowRef(props.campaign.nextAction)
const answers = reactive<Record<string, string>>({})
const {
  activeRun,
  clearHistory,
  errorMessage,
  interrupt,
  latestRun,
  pending,
  refresh,
  respond,
  snapshot,
  start,
} = useLocalCodexCampaign(campaignId)

const canStart = computed(() => Boolean(snapshot.value?.available && instruction.value.trim() && !activeRun.value && !pending.value))
const statusLabel = computed(() => {
  const status = latestRun.value?.status
  if (status === 'completed')
    return '已完成'
  if (status === 'failed')
    return '失败'
  if (status === 'interrupted')
    return '已停止'
  if (status === 'running')
    return '执行中'
  if (status === 'waiting_for_input')
    return '等待确认'
  return '就绪'
})

watch(() => props.campaign.id, () => {
  instruction.value = props.campaign.nextAction
})

watch(() => latestRun.value?.pendingRequest?.requestId, () => {
  Object.keys(answers).forEach(key => delete answers[key])
  for (const question of latestRun.value?.pendingRequest?.questions ?? [])
    answers[question.id] = question.options?.[0]?.label ?? ''
})

async function submit(): Promise<void> {
  const value = instruction.value.trim()
  if (!value)
    return
  await start(value)
  instruction.value = ''
}

async function submitAnswers(): Promise<void> {
  const request = latestRun.value?.pendingRequest
  if (!request)
    return
  const values = Object.fromEntries(Object.entries(answers).filter(([, value]) => value.trim()).map(([id, value]) => [id, [value.trim()]]))
  await respond({ answers: values, requestId: request.requestId })
}
</script>

<template>
  <section class="local-codex-panel">
    <header class="local-codex-head">
      <div>
        <span class="utility-label">Local agent</span>
        <h3><Bot :size="18" />Codex</h3>
      </div>
      <div class="local-codex-status">
        <Badge :variant="activeRun ? 'warning' : latestRun?.status === 'completed' ? 'success' : 'muted'">
          {{ statusLabel }}
        </Badge>
        <span v-if="snapshot?.version">{{ snapshot.version }}</span>
        <Button size="icon" variant="ghost" title="刷新" @click="refresh">
          <RefreshCw :size="15" />
        </Button>
      </div>
    </header>

    <div v-if="snapshot && !snapshot.available" class="codex-notice codex-notice-error">
      <TriangleAlert :size="17" />
      <div><strong>本地 Codex 不可用</strong><p>{{ snapshot.reason }}</p><code>codex login</code></div>
    </div>

    <div v-if="snapshot?.dirtyFiles.length" class="codex-notice">
      <TriangleAlert :size="17" />
      <div>
        <strong>当前工作区已有 {{ snapshot.dirtyFiles.length }} 项改动</strong>
        <p>Codex 会保留这些改动，不会 reset、stash 或覆盖无关文件。</p>
        <details><summary>查看文件</summary><pre>{{ snapshot.dirtyFiles.join('\n') }}</pre></details>
      </div>
    </div>

    <form class="codex-composer" @submit.prevent="submit">
      <label>
        <span>交给 Codex 的任务</span>
        <Textarea v-model="instruction" :disabled="Boolean(activeRun)" maxlength="4000" rows="4" :placeholder="props.campaign.nextAction || '描述要实施的推广任务'" />
      </label>
      <div class="codex-composer-actions">
        <span>自动携带 Campaign ID、revision、目标平台与当前摘要</span>
        <Button type="submit" :disabled="!canStart">
          <Play :size="15" />开始实施
        </Button>
      </div>
    </form>

    <article v-if="latestRun" class="codex-run">
      <header>
        <div><strong>{{ statusLabel }}</strong><time>{{ new Date(latestRun.startedAt).toLocaleString('zh-CN') }}</time></div>
        <Button v-if="activeRun" size="sm" variant="warning" :disabled="pending" @click="interrupt">
          <CircleStop :size="15" />停止
        </Button>
      </header>

      <p class="codex-run-instruction">
        {{ latestRun.instruction }}
      </p>

      <div v-if="latestRun.activities.length" class="codex-activities">
        <div v-for="activity in latestRun.activities" :key="activity.id">
          <span>{{ activity.kind }}</span>
          <strong>{{ activity.label }}</strong>
          <em v-if="activity.status">{{ activity.status }}</em>
          <pre v-if="activity.detail">{{ activity.detail }}</pre>
        </div>
      </div>

      <div v-if="latestRun.pendingRequest" class="codex-request">
        <strong>Codex 正在等待你的确认</strong>
        <p v-if="latestRun.pendingRequest.reason">
          {{ latestRun.pendingRequest.reason }}
        </p>
        <code v-if="latestRun.pendingRequest.command">{{ latestRun.pendingRequest.command }}</code>

        <template v-if="latestRun.pendingRequest.questions?.length">
          <label v-for="question in latestRun.pendingRequest.questions" :key="question.id">
            <span>{{ question.header }}</span>
            <p>{{ question.question }}</p>
            <select v-if="question.options?.length" v-model="answers[question.id]" class="ui-select focus-ring">
              <option v-for="option in question.options" :key="option.label" :value="option.label">
                {{ option.label }} — {{ option.description }}
              </option>
            </select>
            <Input v-if="question.isSecret" v-model="answers[question.id]" type="password" />
            <Textarea v-else v-model="answers[question.id]" rows="2" />
          </label>
          <Button :disabled="pending" @click="submitAnswers">
            提交回答
          </Button>
        </template>
        <div v-else class="codex-request-actions">
          <Button variant="outline" :disabled="pending" @click="respond({ decision: 'decline', requestId: latestRun.pendingRequest!.requestId })">
            拒绝
          </Button>
          <Button v-if="latestRun.pendingRequest.method !== 'mcpServer/elicitation/request'" :disabled="pending" @click="respond({ decision: 'accept', requestId: latestRun.pendingRequest!.requestId })">
            允许本次
          </Button>
        </div>
      </div>

      <div v-if="latestRun.finalMessage" class="codex-final">
        <span>最终回复</span>
        <pre>{{ latestRun.finalMessage }}</pre>
      </div>
      <p v-if="latestRun.error" class="form-error">
        {{ latestRun.error }}
      </p>

      <details v-if="latestRun.diff">
        <summary>查看工作区 diff</summary><pre class="codex-debug">{{ latestRun.diff }}</pre>
      </details>
      <details v-if="latestRun.debugEvents.length">
        <summary>调试事件 · {{ latestRun.debugEvents.length }}</summary><pre class="codex-debug">{{ JSON.stringify(latestRun.debugEvents, null, 2) }}</pre>
      </details>
    </article>

    <footer v-if="snapshot?.conversation.runs.length" class="codex-history-footer">
      <span>本地保留最近 {{ snapshot.conversation.runs.length }} 次执行</span>
      <Button size="sm" variant="ghost" :disabled="Boolean(activeRun) || pending" @click="clearHistory">
        <Trash2 :size="14" />清除本地历史
      </Button>
    </footer>

    <p v-if="errorMessage" class="form-error">
      {{ errorMessage }}
    </p>
  </section>
</template>

<style scoped>
.local-codex-panel {
  display: grid;
  gap: 14px;
}

.local-codex-head,
.local-codex-status,
.codex-composer-actions,
.codex-run > header,
.codex-history-footer,
.codex-request-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.local-codex-head h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 5px 0 0;
}

.local-codex-status span,
.codex-composer-actions span,
.codex-history-footer span,
.codex-run time {
  color: var(--ink-faint);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.6rem;
}

.codex-notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--warning);
  border-radius: 7px;
  color: var(--warning);
  background: rgb(var(--warning-rgb) / 0.06);
}

.codex-notice-error {
  border-color: var(--danger);
  color: var(--danger);
}

.codex-notice p,
.codex-request p {
  margin: 4px 0;
  color: var(--ink-soft);
  font-size: 0.66rem;
}

.codex-composer,
.codex-run,
.codex-request,
.codex-final {
  display: grid;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--control-background);
}

.codex-composer label,
.codex-request label {
  display: grid;
  gap: 7px;
}

.codex-composer label > span,
.codex-request label > span,
.codex-final > span {
  color: var(--ink-faint);
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.codex-run > header > div {
  display: grid;
  gap: 3px;
}

.codex-run-instruction {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.72rem;
}

.codex-activities {
  display: grid;
  gap: 7px;
}

.codex-activities > div {
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr) auto;
  gap: 9px;
  padding: 9px 10px;
  border-left: 2px solid var(--draft);
  background: rgb(var(--draft-rgb) / 0.04);
  font-size: 0.64rem;
}

.codex-activities span,
.codex-activities em {
  color: var(--ink-faint);
  font-family: 'IBM Plex Mono', monospace;
  font-style: normal;
}

.codex-activities pre {
  grid-column: 2 / -1;
}

.codex-request {
  border-color: var(--warning);
}

.codex-final pre,
.codex-debug,
.codex-notice pre,
.codex-activities pre {
  overflow: auto;
  max-height: 360px;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.63rem;
  line-height: 1.6;
}

details summary {
  cursor: pointer;
  color: var(--ink-soft);
  font-size: 0.64rem;
}

@media (max-width: 720px) {
  .codex-composer-actions,
  .codex-history-footer {
    align-items: stretch;
    flex-direction: column;
  }

  .codex-activities > div {
    grid-template-columns: 1fr;
  }

  .codex-activities pre {
    grid-column: 1;
  }
}
</style>
