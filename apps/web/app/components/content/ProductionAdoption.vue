<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, ref, shallowRef, watch } from 'vue'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'
import { Textarea } from '../ui/textarea'

interface DiffLine {
  kind: 'added' | 'context' | 'removed' | 'skip'
  text: string
}

const props = defineProps<{ campaign: Campaign }>()
const emit = defineEmits<{ changed: [] }>()
const MAX_DIFF_ROWS = 400
const open = shallowRef(false)
const showAllDiffRows = shallowRef(false)
const labels = { brief: 'Brief', script: '脚本', storyboard: '分镜' }
const fields = ['brief', 'script', 'storyboard'] as const
const activeDoc = shallowRef<typeof fields[number]>('brief')
const form = ref({ brief: '', script: '', storyboard: '', url: '', version: '', retrievedAt: '' })
const preview = shallowRef<{ proposalHash: string, changes: Array<{ kind: keyof typeof labels, before: string, after: string, changed: boolean }> }>()
const validationError = shallowRef('')
const { errorMessage, pending, run } = useWorkbenchMutation()
const ready = computed(() => fields.every(kind => form.value[kind].trim()) && Boolean(form.value.url.trim()) && Boolean(form.value.retrievedAt))

watch(() => props.campaign.revision, () => {
  preview.value = undefined
})
watch(form, () => {
  preview.value = undefined
  validationError.value = ''
}, { deep: true })

function formatLocalDatetime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fillNow(): void {
  form.value.retrievedAt = formatLocalDatetime(new Date())
}

function start(): void {
  form.value = {
    brief: props.campaign.content?.brief.markdown ?? '',
    script: props.campaign.content?.script.markdown ?? '',
    storyboard: props.campaign.content?.storyboard.markdown ?? '',
    url: props.campaign.content?.script.provenance?.url ?? '',
    version: '',
    retrievedAt: '',
  }
  activeDoc.value = 'brief'
  preview.value = undefined
  validationError.value = ''
  open.value = true
}

function capDiffRows(lines: DiffLine[]): { lines: DiffLine[], truncated: boolean } {
  if (showAllDiffRows.value || lines.length <= MAX_DIFF_ROWS)
    return { lines, truncated: false }
  return {
    lines: [
      ...lines.slice(0, MAX_DIFF_ROWS - 1),
      { kind: 'skip', text: `… 差异超过 ${MAX_DIFF_ROWS} 行（共 ${lines.length} 行），可点击下方展开查看全部 …` },
    ],
    truncated: true,
  }
}

function collapseContextLines(raw: DiffLine[]): DiffLine[] {
  const visible = raw.map(() => false)
  for (let k = 0; k < raw.length; k++) {
    if (raw[k]!.kind !== 'context') {
      for (let d = Math.max(0, k - 2); d <= Math.min(raw.length - 1, k + 2); d++)
        visible[d] = true
    }
  }
  const collapsed: DiffLine[] = []
  let hiddenCount = 0
  for (let k = 0; k < raw.length; k++) {
    if (visible[k]) {
      if (hiddenCount > 0) {
        collapsed.push({ kind: 'skip', text: `… 省略 ${hiddenCount} 行未变更内容 …` })
        hiddenCount = 0
      }
      collapsed.push(raw[k]!)
    }
    else {
      hiddenCount++
    }
  }
  if (hiddenCount > 0)
    collapsed.push({ kind: 'skip', text: `… 省略 ${hiddenCount} 行未变更内容 …` })
  return collapsed
}

function computeLineDiff(beforeText: string, afterText: string): { lines: DiffLine[], truncated: boolean } {
  if (beforeText === afterText)
    return { lines: [{ kind: 'context', text: '（内容与当前制作稿完全一致）' }], truncated: false }

  const beforeLines = beforeText ? beforeText.split('\n') : []
  const afterLines = afterText ? afterText.split('\n') : []
  let prefix = 0
  while (prefix < beforeLines.length && prefix < afterLines.length && beforeLines[prefix] === afterLines[prefix])
    prefix++

  let suffix = 0
  while (
    suffix < beforeLines.length - prefix
    && suffix < afterLines.length - prefix
    && beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix++
  }

  const midBefore = beforeLines.slice(prefix, beforeLines.length - suffix)
  const midAfter = afterLines.slice(prefix, afterLines.length - suffix)
  const m = midBefore.length
  const n = midAfter.length
  const midLines: DiffLine[] = []
  if (m * n > 200_000) {
    if (showAllDiffRows.value) {
      for (const text of midBefore)
        midLines.push({ kind: 'removed', text })
      for (const text of midAfter)
        midLines.push({ kind: 'added', text })
    }
    else {
      const halfLimit = Math.floor((MAX_DIFF_ROWS - 4) / 2)
      const beforeSliceCount = Math.min(midBefore.length, halfLimit)
      for (let idx = 0; idx < beforeSliceCount; idx++)
        midLines.push({ kind: 'removed', text: midBefore[idx]! })
      if (midBefore.length > halfLimit)
        midLines.push({ kind: 'skip', text: `… 另有 ${midBefore.length - halfLimit} 行删除未展示 …` })
      const afterSliceCount = Math.min(midAfter.length, halfLimit)
      for (let idx = 0; idx < afterSliceCount; idx++)
        midLines.push({ kind: 'added', text: midAfter[idx]! })
      if (midAfter.length > halfLimit)
        midLines.push({ kind: 'skip', text: `… 另有 ${midAfter.length - halfLimit} 行新增未展示 …` })
      return { lines: midLines, truncated: midBefore.length > halfLimit || midAfter.length > halfLimit }
    }
  }
  else {
    const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1))
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i]![j] = midBefore[i] === midAfter[j]
          ? (dp[i + 1]![j + 1] ?? 0) + 1
          : Math.max(dp[i + 1]![j] ?? 0, dp[i]![j + 1] ?? 0)
      }
    }
    let i = 0
    let j = 0
    while (i < m && j < n) {
      if (midBefore[i] === midAfter[j]) {
        midLines.push({ kind: 'context', text: midBefore[i]! })
        i++
        j++
      }
      else if ((dp[i + 1]![j] ?? 0) >= (dp[i]![j + 1] ?? 0)) {
        midLines.push({ kind: 'removed', text: midBefore[i]! })
        i++
      }
      else {
        midLines.push({ kind: 'added', text: midAfter[j]! })
        j++
      }
    }
    while (i < m)
      midLines.push({ kind: 'removed', text: midBefore[i++]! })
    while (j < n)
      midLines.push({ kind: 'added', text: midAfter[j++]! })
  }

  const raw: DiffLine[] = []
  for (let idx = 0; idx < prefix; idx++)
    raw.push({ kind: 'context', text: beforeLines[idx]! })
  for (const line of midLines)
    raw.push(line)
  for (let idx = beforeLines.length - suffix; idx < beforeLines.length; idx++)
    raw.push({ kind: 'context', text: beforeLines[idx]! })
  return capDiffRows(collapseContextLines(raw))
}

async function submit(mode: 'preview' | 'apply'): Promise<void> {
  validationError.value = ''
  if (!ready.value) {
    const missing: string[] = []
    if (!form.value.url.trim())
      missing.push('原稿链接')
    if (!form.value.retrievedAt)
      missing.push('实际读取时间')
    for (const kind of fields) {
      if (!form.value[kind].trim())
        missing.push(labels[kind])
    }
    validationError.value = `请先补全以下必填项：${missing.join('、')}。`
    return
  }

  const proposalHash = preview.value?.proposalHash
  const result = await run(() => $fetch<{ preview?: NonNullable<typeof preview.value>, campaign?: Campaign }>(`/api/campaigns/${encodeURIComponent(props.campaign.id)}/content/adopt`, {
    method: 'POST',
    body: {
      mode,
      proposalHash,
      expectedRevision: props.campaign.revision,
      expectedSourceRevision: props.campaign.content?.sourceRevision ?? 0,
      brief: form.value.brief,
      script: form.value.script,
      storyboard: form.value.storyboard,
      source: { url: form.value.url, version: form.value.version || undefined, retrievedAt: new Date(form.value.retrievedAt).toISOString() },
    },
  }))
  if (result?.preview)
    preview.value = result.preview
  if (result?.campaign) {
    open.value = false
    emit('changed')
  }
}
</script>

<template>
  <section class="ui-panel adoption-panel">
    <h3>采用制作稿</h3>
    <p>从已读取的飞书笔记或其他原稿粘贴本次采用的内容，核对差异后保存为制作版本。</p>
    <Button v-if="!open" variant="outline" @click="start">
      整理采用内容
    </Button>
    <form v-else class="adoption-form" novalidate @submit.prevent="submit('preview')">
      <div class="adoption-meta-grid">
        <label>
          <span>原稿链接</span>
          <Input v-model="form.url" required type="url" :disabled="pending" placeholder="https://..." />
        </label>
        <label>
          <span>原稿版本（可选）</span>
          <Input v-model="form.version" maxlength="160" :disabled="pending" placeholder="例如 v3 / rev-12" />
        </label>
      </div>
      <div class="adoption-time-field">
        <label>
          <span>实际读取时间（复制或读取飞书原稿时的时间）</span>
          <Input v-model="form.retrievedAt" required type="datetime-local" :disabled="pending" />
        </label>
        <Button type="button" size="sm" variant="outline" :disabled="pending" @click="fillNow">
          现在
        </Button>
      </div>

      <Tabs v-model="activeDoc" class="adoption-doc-tabs">
        <TabsList aria-label="制作稿文档">
          <TabsTrigger v-for="kind in fields" :key="kind" :value="kind">
            {{ labels[kind] }}
            <span v-if="!form[kind].trim()" class="doc-empty-dot">（未填）</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent v-for="kind in fields" :key="kind" :value="kind" class="adoption-tab-content">
          <label class="adoption-editor">
            <span>{{ labels[kind] }} 正文</span>
            <Textarea v-model="form[kind]" required maxlength="100000" rows="12" :disabled="pending" />
          </label>
        </TabsContent>
      </Tabs>

      <div class="adoption-actions">
        <Button type="submit" :disabled="pending">
          {{ pending ? '正在生成预览…' : '预览采用差异' }}
        </Button>
        <Button type="button" variant="ghost" :disabled="pending" @click="open = false">
          取消
        </Button>
      </div>

      <div v-if="preview" class="adoption-diff">
        <p>保存会撤销未发布内容的旧审批；已有视频保留为待重新确认的草稿。</p>
        <details v-for="change in preview.changes" :key="change.kind" :open="change.changed">
          <summary>{{ labels[change.kind] }} · {{ change.changed ? '有变更' : '未变更' }}</summary>
          <div v-for="(diff, diffIdx) in [computeLineDiff(change.before, change.after)]" :key="diffIdx" class="diff-lines">
            <div
              v-for="(line, lineIdx) in diff.lines"
              :key="lineIdx"
              class="diff-line"
              :data-kind="line.kind"
            >
              <span class="diff-prefix">{{ line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' ' }}</span>
              <code>{{ line.text || ' ' }}</code>
            </div>
            <Button v-if="diff.truncated || showAllDiffRows" type="button" size="sm" variant="ghost" @click="showAllDiffRows = !showAllDiffRows">
              {{ showAllDiffRows ? '折叠长差异' : '展开全部差异' }}
            </Button>
          </div>
        </details>
        <Button type="button" :disabled="pending" @click="submit('apply')">
          确认采用并保存制作版本
        </Button>
      </div>
    </form>
    <p v-if="validationError || errorMessage" class="form-error" role="alert">
      {{ validationError || errorMessage }}
    </p>
  </section>
</template>

<style scoped>
.adoption-panel {
  display: grid;
  gap: 12px;
  padding: 20px;
  margin-bottom: 16px;
}

.adoption-panel h3,
.adoption-panel > p {
  margin: 0;
}

.adoption-panel > p {
  color: var(--ink-soft);
  font-size: var(--text-sm);
  line-height: 1.7;
}

.adoption-form,
.adoption-diff {
  display: grid;
  gap: 14px;
}

.adoption-meta-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.8fr);
}

.adoption-time-field {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.adoption-time-field label {
  flex: 1;
}

.adoption-form label {
  display: grid;
  gap: 6px;
  font-size: var(--text-xs);
  color: var(--ink-soft);
}

.adoption-doc-tabs :deep(.ui-tabs-list) {
  display: grid;
  width: 100%;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-subtle);
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.adoption-doc-tabs :deep(.ui-tabs-trigger) {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  color: var(--ink-soft);
  font-size: var(--text-sm);
}

.adoption-doc-tabs :deep(.ui-tabs-trigger::after) {
  display: none;
}

.adoption-doc-tabs :deep(.ui-tabs-trigger[data-state='active']) {
  background: var(--selection-background);
  color: var(--interactive-strong);
  font-weight: 600;
}

.adoption-tab-content {
  padding: 10px 0 0;
  min-height: 0;
}

.doc-empty-dot {
  color: var(--warning);
  font-size: var(--text-xs);
}

.adoption-actions {
  display: flex;
  gap: 8px;
}

.adoption-diff > p {
  margin: 0;
  color: var(--warning);
  font-size: var(--text-xs);
}

.adoption-diff details {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.adoption-diff summary {
  padding: 10px 14px;
  background: var(--surface-subtle);
  font-size: var(--text-sm);
  font-weight: 600;
  cursor: pointer;
}

.diff-lines {
  max-height: 380px;
  overflow: auto;
  border-top: 1px solid var(--line);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  line-height: 1.65;
}

.diff-line {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr);
  padding: 2px 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.diff-line[data-kind='added'] {
  background: rgb(var(--success-rgb) / 0.12);
  color: var(--success-strong);
}

.diff-line[data-kind='removed'] {
  background: rgb(var(--danger-rgb) / 0.12);
  color: var(--danger);
}

.diff-line[data-kind='skip'] {
  background: var(--surface-subtle);
  color: var(--ink-faint);
  font-style: italic;
}

.diff-prefix {
  user-select: none;
  opacity: 0.7;
}

@media (max-width: 720px) {
  .adoption-meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
