<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { CircleStop, Play, RefreshCw, Trash2, TriangleAlert } from '@lucide/vue'
import { computed, reactive, shallowRef, watch } from '#imports'
import { useLocalCodexCampaign } from '../../composables/useLocalCodexCampaign'
import { getLocalCodexStatus } from '../../utils/local-codex-status'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'

interface Props {
  campaign: Campaign
  monitorOnly?: boolean
  blockingReason?: string
  startupError?: string
  starting?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ settled: [] }>()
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

watch(() => latestRun.value?.status, (status) => {
  if (props.monitorOnly && status && ['completed', 'failed', 'interrupted'].includes(status))
    emit('settled')
})

const canStart = computed(() => Boolean(snapshot.value?.available && instruction.value.trim() && !activeRun.value && !pending.value))
const status = computed(() => getLocalCodexStatus({ available: snapshot.value?.available, status: latestRun.value?.status, monitorOnly: props.monitorOnly, blocked: props.blockingReason, error: props.startupError, starting: props.starting }))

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
  <section class="local-codex-panel" :class="{ 'local-codex-monitor': props.monitorOnly }">
    <header class="local-codex-head">
      <div class="local-codex-identity">
        <span class="i-simple-icons-openai codex-brand" aria-hidden="true" />
        <div>
          <h3>{{ props.monitorOnly ? 'Codex 发布任务' : 'Codex 本地助手' }}</h3>
          <p>{{ props.monitorOnly ? '使用已批准的文案与素材' : '在当前工作区执行任务' }}</p>
        </div>
      </div>
      <div class="local-codex-status">
        <Badge :variant="status.tone">
          {{ status.label }}
        </Badge>
        <Button size="icon" variant="ghost" :title="snapshot?.version ? `刷新状态 · ${snapshot.version}` : '刷新状态'" aria-label="刷新执行器状态" @click="refresh">
          <RefreshCw :size="15" />
        </Button>
      </div>
    </header>
    <p class="codex-status-detail" :role="props.startupError || props.blockingReason ? 'alert' : 'status'">
      {{ status.detail }}
    </p>

    <div v-if="snapshot && !snapshot.available" class="codex-notice codex-notice-error">
      <TriangleAlert :size="17" />
      <div><strong>本地 Codex 不可用</strong><p>{{ snapshot.reason }}</p><code>codex login</code></div>
    </div>

    <div v-if="!props.monitorOnly && snapshot?.dirtyFiles.length" class="codex-notice">
      <TriangleAlert :size="17" />
      <div>
        <strong>当前工作区已有 {{ snapshot.dirtyFiles.length }} 项改动</strong>
        <p>Codex 会保留这些改动，不会 reset、stash 或覆盖无关文件。</p>
        <details><summary>查看文件</summary><pre>{{ snapshot.dirtyFiles.join('\n') }}</pre></details>
      </div>
    </div>

    <form v-if="!props.monitorOnly" class="codex-composer" @submit.prevent="submit">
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
        <div><strong>{{ status.label }}</strong><time>{{ new Date(latestRun.startedAt).toLocaleString('zh-CN') }}</time></div>
        <Button v-if="activeRun" size="sm" variant="warning" :disabled="pending" @click="interrupt">
          <CircleStop :size="15" />停止
        </Button>
      </header>

      <p v-if="!props.monitorOnly" class="codex-run-instruction">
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
          <Button v-if="latestRun.pendingRequest.driveConfirmation || latestRun.pendingRequest.method !== 'mcpServer/elicitation/request'" :disabled="pending" @click="respond({ decision: 'accept', requestId: latestRun.pendingRequest!.requestId })">
            {{ latestRun.pendingRequest.driveConfirmation ? '确认同步' : '允许本次' }}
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
  gap: var(--space-3);
  margin-block: var(--space-4);
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--control-background);
}

.local-codex-monitor { margin-inline: var(--space-6); min-width: 0; }

.local-codex-head,
.local-codex-status,
.codex-composer-actions,
.codex-run > header,
.codex-history-footer,
.codex-request-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.local-codex-head { flex-wrap: wrap; }
.local-codex-identity { display: flex; align-items: center; gap: var(--space-3); }
.codex-brand { width: 28px; height: 28px; flex: none; color: var(--ink); }
.local-codex-head h3 { margin: 0; font-size: var(--text-base); font-weight: 600; }
.local-codex-identity p, .codex-status-detail { margin: 0; font-size: var(--text-xs); line-height: 1.6; color: var(--ink-soft); }
.local-codex-identity p { margin-top: var(--space-1); }
.codex-status-detail { padding-top: var(--space-3); border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.local-codex-status { gap: var(--space-2); flex-wrap: wrap; }
.codex-composer-actions span, .codex-history-footer span, .codex-run time { color: var(--ink-faint); font-size: var(--text-xs); }

.codex-notice {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3);
  border: 1px solid var(--warning);
  border-radius: var(--radius-control);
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
  font-size: var(--text-xs);
}

.codex-composer,
.codex-run,
.codex-request,
.codex-final {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--control-background);
}

.codex-composer label,
.codex-request label {
  display: grid;
  gap: var(--space-2);
}

.codex-composer label > span,
.codex-request label > span,
.codex-final > span {
  color: var(--ink-faint);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.codex-run > header > div {
  display: grid;
  gap: var(--space-1);
}

.codex-run-instruction {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.codex-activities {
  display: grid;
  gap: var(--space-2);
}

.codex-activities > div {
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr) auto;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-left: 2px solid var(--draft);
  background: rgb(var(--draft-rgb) / 0.04);
  font-size: var(--text-xs);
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
  font-size: var(--text-xs);
  line-height: 1.6;
}

details summary {
  cursor: pointer;
  color: var(--ink-soft);
  font-size: var(--text-xs);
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
