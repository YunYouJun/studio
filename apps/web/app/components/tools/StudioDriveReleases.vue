<script setup lang="ts">
import { CloudUpload, ExternalLink, RefreshCw } from '@lucide/vue'
import { computed, shallowRef } from '#imports'
import { useDriveReleases } from '../../composables/useDriveReleases'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'

const { automatic, busy, error, keep, plan, project, projectId, projects, run } = useDriveReleases()
const confirm = shallowRef(false)
const labels = { upload: '新增', update: '原址更新', skip: '跳过' }
const changes = computed(() => plan.value?.files.filter(f => f.action !== 'skip') ?? [])
const size = computed(() => (changes.value.reduce((sum, f) => sum + f.bytes, 0) / 1024 ** 2).toFixed(1))
</script>

<template>
  <section id="drive-releases" class="releases" aria-labelledby="releases-title">
    <div class="row">
      <h2 id="releases-title">
        成片同步到 Google Drive
      </h2>
      <Badge v-if="project?.automatic" variant="success">
        自动同步中
      </Badge>
      <Button class="refresh" size="sm" variant="outline" :disabled="busy" @click="run('list')">
        <RefreshCw :size="14" /> 刷新
      </Button>
    </div>
    <p>按项目保存定稿。新版沿用当前文件链接，过期版本独占的文件移入云端回收站。本地文件保持原样。</p>
    <div v-if="project" class="row">
      <label class="field">
        项目
        <select v-model="projectId" :disabled="busy">
          <option v-for="item in projects" :key="item.projectId" :value="item.projectId">
            {{ item.projectId }} · {{ item.title }}
          </option>
        </select>
      </label>
      <label>
        保留策略
        <select v-model="keep" :disabled="busy">
          <option :value="3">最新 3 版</option>
          <option :value="1">仅最新版</option>
        </select>
      </label>
      <label class="toggle">
        <Checkbox :model-value="automatic" :disabled="busy" @update:model-value="automatic = Boolean($event)" />
        自动同步
      </label>
      <Button size="sm" :disabled="busy || !project.candidate" @click="run('preview')">
        <CloudUpload :size="15" /> 预演同步
      </Button>
      <Button v-if="project.automatic" variant="outline" size="sm" :disabled="busy" @click="run('pause')">
        暂停自动同步
      </Button>
    </div>
    <div v-if="project" class="summary">
      <div>本地定稿 <strong>{{ project.candidate ?? '未找到' }}</strong></div>
      <div>上次同步保留 <strong>{{ project.synced.join('、') || '暂无记录' }}</strong></div>
      <a v-if="project.folderUrl" :href="project.folderUrl" target="_blank" rel="noopener noreferrer">
        打开云端目录 <ExternalLink :size="13" />
      </a>
      <div v-if="project.cleanupPending">
        待重试清理 {{ project.cleanupPending }} 个文件
      </div>
    </div>
    <p v-if="automatic">
      确认同步后，Studio 运行期间每两分钟检查一次本项目。仅同步通过质检的新版本。
    </p>
    <div aria-live="polite">
      <p v-if="busy">
        正在处理，请稍候…
      </p>
      <p v-else-if="error || plan?.blocked || project?.lastError" class="notice">
        {{ error || plan?.blocked || project?.lastError }}
      </p>
      <p v-else-if="!project">
        还没有定稿包。将带质检报告和 SHA256SUMS 的 v1、v2 等版本目录放在 .studio/publish/企划目录下。
      </p>
    </div>
    <template v-if="plan && !busy">
      <strong>{{ plan.completed ? '同步完成' : plan.blocked ? '仅本地检查' : '预演完成' }} · 变更 {{ changes.length }} 个文件（{{ size }} MiB），跳过 {{ plan.files.length - changes.length }} 个</strong>
      <details>
        <summary>查看文件与版本明细</summary>
        <p v-for="file in plan.files" :key="file.name">
          {{ labels[file.action] }} · {{ file.name }}
        </p>
      </details>
      <p>保留 {{ plan.retained.join('、') }}</p>
      <p v-if="plan.expired.length" class="notice">
        {{ plan.completed ? '已淘汰' : '将淘汰' }} {{ plan.expired.join('、') }}
      </p>
      <div v-if="plan.planId" class="row">
        <Button size="sm" @click="confirm = true">
          确认同步
        </Button>
        <Dialog v-model:open="confirm">
          <DialogContent>
            <DialogHeader>
              <DialogTitle>同步 {{ projectId }} 到 Google Drive？</DialogTitle>
              <DialogDescription>
                本次同步 {{ plan.candidate }}，保留最近 {{ keep }} 版。
                {{ automatic ? '同时启用自动同步。后续定稿将按此策略自动清理。' : '执行后自动同步将保持关闭。' }}
                <template v-if="plan.expired.length">
                  过期版本 {{ plan.expired.join('、') }} 独占的文件将移入回收站。
                </template>
                <template v-if="plan.cleanupPending">
                  另有 {{ plan.cleanupPending }} 个待清理文件。
                </template>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" @click="confirm = false">
                取消
              </Button>
              <Button @click="confirm = false; run('apply')">
                执行同步
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </template>
  </section>
</template>

<style scoped>
.releases {
  display: grid;
  gap: 12px;
  padding: 18px 20px;
  scroll-margin-top: 64px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
  grid-template-columns: minmax(0, 1fr);
}
h2, p { margin: 0; }
h2 { font-size: 1rem; }
p, label, details, .summary { color: var(--ink-soft); font-size: var(--text-xs); line-height: 1.65; }
.row, .summary, .toggle { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.summary { padding: 10px 14px; background: var(--surface-subtle); border-radius: var(--radius-control); gap: 8px 24px; }
.summary strong { color: var(--ink); margin-left: 4px; }
.summary a { display: inline-flex; align-items: center; gap: 4px; }
.field { flex: 1 1 280px; min-width: 0; }
.refresh { margin-left: auto; }
.row:has(select) { align-items: flex-end; }
.toggle { min-height: 34px; }
select { display: block; width: 100%; height: 34px; padding: 0 10px; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-control); }
.notice { color: var(--warning); }
summary, select { cursor: pointer; }
</style>
