<script setup lang="ts">
import type { SyncRunResult, SyncTargetName } from '#shared/local-tools'
import { CloudDownload, CloudUpload, RefreshCw, TriangleAlert } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, onMounted, shallowRef } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'

const TARGET_LABELS: Record<SyncTargetName, { hint: string, label: string }> = {
  assets: { hint: '.studio/assets/_shared', label: '共享源资产' },
  control: { hint: '.studio/control', label: '控制面快照' },
  models: { hint: '.studio/models', label: '3D 模型库' },
  references: { hint: '.studio/references', label: '参考素材库' },
}

const ALL_TARGETS: readonly SyncTargetName[] = ['control', 'assets', 'models', 'references']

const confirmOpen = shallowRef(false)
const loading = shallowRef(false)
const runningAction = shallowRef<'' | 'pull' | 'push'>('')
const busy = computed(() => loading.value || !!runningAction.value)
const selectedTargets = shallowRef<SyncTargetName[]>([...ALL_TARGETS])
const result = shallowRef<SyncRunResult | null>(null)
const errorMessage = shallowRef('')

const hasTargets = computed(() => selectedTargets.value.length > 0)

function isTargetSelected(target: SyncTargetName): boolean {
  return selectedTargets.value.includes(target)
}

function toggleTarget(target: SyncTargetName, checked: boolean): void {
  if (busy.value)
    return
  result.value = null
  errorMessage.value = ''
  const next = new Set(selectedTargets.value)
  if (checked)
    next.add(target)
  else
    next.delete(target)
  selectedTargets.value = ALL_TARGETS.filter(item => next.has(item))
}

async function fetchStatus(): Promise<void> {
  if (!hasTargets.value || busy.value)
    return
  result.value = null
  loading.value = true
  errorMessage.value = ''
  try {
    result.value = await $fetch<SyncRunResult>('/api/tools/sync/status', {
      query: { only: selectedTargets.value.join(',') },
    })
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    loading.value = false
  }
}

async function runSync(command: 'pull' | 'push', dryRun = true): Promise<void> {
  if (!hasTargets.value || busy.value)
    return
  if (!dryRun) {
    const preview = result.value
    if (!preview?.available || !preview.dryRun || preview.command !== command || preview.hasConflicts || preview.targets.join() !== selectedTargets.value.join())
      return
    confirmOpen.value = false
  }
  result.value = null
  runningAction.value = command
  errorMessage.value = ''
  try {
    result.value = await $fetch<SyncRunResult>('/api/tools/sync/run', {
      body: {
        command,
        dryRun,
        targets: selectedTargets.value,
      },
      method: 'POST',
    })
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    runningAction.value = ''
  }
}

onMounted(() => {
  void fetchStatus()
})
</script>

<template>
  <section id="studio-sync" class="sync-panel" aria-labelledby="studio-sync-title">
    <div class="sync-head">
      <div>
        <div class="sync-title-row">
          <h2 id="studio-sync-title">
            跨设备同步
          </h2>
          <Badge v-if="busy" variant="info">
            {{ loading ? '正在比对本地文件…' : '正在处理…' }}
          </Badge>
          <Badge v-else-if="result?.available && !result.hasConflicts" variant="success">
            {{ result.command === 'status' ? '已检查本地清单' : result.dryRun ? '预演完成' : '同步完成' }}
          </Badge>
          <Badge v-else-if="result?.hasConflicts" variant="warning">
            存在冲突
          </Badge>
          <Badge v-else-if="result && !result.available" variant="muted">
            操作未完成
          </Badge>
        </div>
        <p>
          状态检查只比对本地文件与 <code>MANIFEST.json</code>。预演会读取 Google Drive，确认执行后才会写入。
        </p>
      </div>

      <div class="sync-actions">
        <Button
          size="sm"
          variant="outline"
          :disabled="busy || !hasTargets"
          @click="fetchStatus"
        >
          <RefreshCw :size="14" :class="{ 'is-spin': loading }" />
          <span>检查状态</span>
        </Button>

        <Button
          size="sm"
          variant="outline"
          :disabled="busy || !hasTargets"
          @click="runSync('push')"
        >
          <CloudUpload :size="14" />
          <span>预演推送</span>
        </Button>

        <Button
          size="sm"
          variant="outline"
          :disabled="busy || !hasTargets"
          @click="runSync('pull')"
        >
          <CloudDownload :size="14" />
          <span>预演拉取</span>
        </Button>
      </div>
    </div>

    <div class="sync-targets-bar" role="group" aria-label="同步范围">
      <label v-for="target in ALL_TARGETS" :key="target" class="sync-target-check">
        <Checkbox
          :disabled="busy"
          :model-value="isTargetSelected(target)"
          @update:model-value="toggleTarget(target, Boolean($event))"
        />
        <span>{{ TARGET_LABELS[target].label }}</span>
        <code>{{ TARGET_LABELS[target].hint }}</code>
      </label>
    </div>

    <div v-if="errorMessage || (result && !result.available && result.error)" class="sync-notice">
      <TriangleAlert :size="15" aria-hidden="true" />
      <span>{{ errorMessage || result?.error }}</span>
    </div>

    <div v-else-if="result?.items.length" class="sync-grid">
      <article v-for="item in result.items" :key="item.target" class="sync-card">
        <div class="sync-card-head">
          <strong>{{ TARGET_LABELS[item.target].label }}</strong>
          <Badge :variant="item.conflicts?.length ? 'warning' : (item.newLocal || item.modifiedLocal || item.missingLocal) ? 'info' : 'muted'">
            {{ item.target }}
          </Badge>
        </div>

        <dl v-if="result.command === 'status'" class="sync-metrics">
          <div>
            <dt>未变更</dt>
            <dd>{{ item.unchanged }}</dd>
          </div>
          <div>
            <dt>新增</dt>
            <dd>{{ item.newLocal }}</dd>
          </div>
          <div>
            <dt>修改</dt>
            <dd>{{ item.modifiedLocal }}</dd>
          </div>
          <div>
            <dt>缺失</dt>
            <dd>{{ item.missingLocal }}</dd>
          </div>
        </dl>

        <p v-if="result.command !== 'status'" class="sync-action-summary">
          {{ result.dryRun ? '[预演] ' : '' }}
          <template v-if="result.command === 'push'">
            上传 {{ item.uploaded ?? 0 }} · 更新 {{ item.updated ?? 0 }} · 跳过 {{ item.skipped ?? 0 }}
          </template>
          <template v-else>
            下载 {{ item.downloaded ?? 0 }} · 覆盖 {{ item.overwritten ?? 0 }} · 跳过 {{ item.skipped ?? 0 }}
          </template>
        </p>

        <details v-if="item.changes.length" class="sync-changes">
          <summary>查看文件明细</summary>
          <div v-for="change in item.changes" :key="change.label">
            <p v-for="path in change.paths" :key="path">
              {{ change.label }} · {{ path }}
            </p>
          </div>
        </details>
        <p v-if="item.conflicts?.length" class="sync-conflicts">
          冲突文件：{{ item.conflicts.join('、') }}
        </p>
      </article>
    </div>
    <p v-else-if="!busy" class="sync-notice">
      {{ hasTargets ? '范围已变更，请重新检查或预演。' : '请选择同步范围。' }}
    </p>
    <div v-if="result?.available && result.dryRun && !result.hasConflicts && result.command !== 'status'" class="sync-actions">
      <Button size="sm" :disabled="busy" @click="confirmOpen = true">
        {{ result.command === 'push' ? '确认推送到云端' : '确认拉取到本机' }}
      </Button>
      <Dialog v-model:open="confirmOpen">
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{{ result.command === 'push' ? '推送到 Google Drive？' : '从 Google Drive 拉取？' }}</DialogTitle>
            <DialogDescription>
              {{ result.targets.map(target => TARGET_LABELS[target].label).join('、') }}。
              {{ result.command === 'push' ? '将上传本地改动并更新云端清单。' : '将下载远端改动并更新本地文件，遇到冲突不会强制覆盖。' }}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" @click="confirmOpen = false">
              取消
            </Button>
            <Button @click="runSync(result.command === 'push' ? 'push' : 'pull', false)">
              {{ result.command === 'push' ? '执行推送' : '执行拉取' }}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  </section>
</template>

<style scoped>
.sync-panel {
  scroll-margin-top: 64px;
  overflow-wrap: anywhere;
  grid-template-columns: minmax(0, 1fr);
  display: grid;
  gap: 14px;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.sync-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.sync-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sync-head h2 {
  margin: 0;
  font-size: 1rem;
}

.sync-head p {
  margin: 6px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  line-height: 1.55;
}

.sync-head code,
.sync-target-check code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: 0.72rem;
}

.sync-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sync-target-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  cursor: pointer;
}

.sync-targets-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.sync-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgb(var(--warning-rgb) / 0.35);
  border-radius: var(--radius-control);
  color: var(--warning);
  background: var(--surface-subtle);
  font-size: var(--text-xs);
  line-height: 1.5;
  word-break: break-word;
}

.sync-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
}

.sync-card {
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-subtle);
}

.sync-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--text-sm);
}

.sync-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin: 0;
}

.sync-metrics > div {
  padding: 6px 4px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  text-align: center;
}

.sync-metrics dt {
  color: var(--ink-faint);
  font-size: 0.68rem;
}

.sync-metrics dd {
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-weight: 700;
}

.sync-action-summary,
.sync-conflicts {
  margin: 0;
  font-size: var(--text-xs);
}

.sync-action-summary {
  color: var(--interactive-strong);
  font-family: var(--font-mono);
}

.sync-conflicts {
  color: var(--danger);
}

.is-spin {
  animation: sync-spin 0.9s linear infinite;
}

@keyframes sync-spin {
  to {
    transform: rotate(360deg);
  }
}
.sync-changes {
  font-size: var(--text-xs);
  max-height: 190px;
  overflow: auto;
}

.sync-changes summary {
  color: var(--interactive-strong);
  cursor: pointer;
}
</style>
