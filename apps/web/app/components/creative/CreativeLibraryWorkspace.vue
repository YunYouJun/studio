<script setup lang="ts">
import type { CreativeKind, CreativeRecord, CreativeSnapshot } from '../../../shared/creative-library-types'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { useFetch } from '#imports'
import { CREATIVE_STAGES } from '#shared/creative-library'
import { getApiErrorMessage } from '../../utils/api-errors'
import { downloadBrowserBlob } from '../../utils/browser-download'
import { Button } from '../ui/button'
import CreativeRecordEditor from './CreativeRecordEditor.vue'

const { data: response, error, status, refresh } = await useFetch<CreativeSnapshot>('/api/creative-library', { server: false, lazy: true, timeout: 60_000 })
const data = shallowRef<CreativeSnapshot>()
watch(response, (value) => {
  if (value)
    data.value = value
}, { immediate: true })
const kind = shallowRef<CreativeKind>('topics')
const query = shallowRef('')
const showArchived = shallowRef(false)
const editor = shallowRef<{ id: string, kind: CreativeKind, record?: CreativeRecord }>()
const notice = shallowRef('')
const exporting = shallowRef(false)
const loading = computed(() => status.value === 'idle' || status.value === 'pending')
const errorMessage = computed(() => {
  if (!error.value)
    return ''
  if (error.value.statusCode === 403)
    return '当前登录身份不是创作库配置的所有者，无法读取飞书选题。请切换到所有者账号，或检查 Studio 的创作库所有者配置。'
  if (error.value.statusCode === 503)
    return '飞书创作库配置不完整，请检查应用凭据与选题、项目表配置。'
  return getApiErrorMessage(error.value)
})
const canEdit = computed(() => Boolean(data.value?.writable && !error.value && status.value !== 'pending'))
const rows = computed(() => (data.value?.[kind.value] ?? []).filter(row => (showArchived.value || row.stage !== '已归档') && `${row.title} ${row.description}`.toLowerCase().includes(query.value.toLowerCase())))
const columns = computed(() => CREATIVE_STAGES.filter(stage => showArchived.value || stage !== '已归档').map(stage => ({ stage, rows: rows.value.filter(row => row.stage === stage) })))
function edit(record?: CreativeRecord) {
  if (editor.value) {
    notice.value = '请先保存或关闭当前编辑，再打开另一条记录。'
    return
  }
  editor.value = { id: record?.id ?? crypto.randomUUID(), kind: kind.value, record }
  notice.value = ''
}
async function saved(record: CreativeRecord) {
  editor.value = undefined
  notice.value = `「${record.title}」已写入飞书。`
  await refresh()
}
async function exportData() {
  exporting.value = true
  try {
    const blob = await $fetch('/api/creative-library/export', { responseType: 'blob', retry: 0, timeout: 60_000 })
    downloadBrowserBlob(blob, `studio-creative-library-${new Date().toISOString().slice(0, 10)}.json`)
    notice.value = '已生成创作数据导出；文档正文、媒体与制作记录需分别备份。'
  }
  catch {
    notice.value = '导出失败，未生成备份。请确认飞书可访问后重试；已有输入仍保留。'
  }
  finally { exporting.value = false }
}
</script>

<template>
  <main class="creative-workspace">
    <header class="creative-header">
      <div>
        <p class="utility-label">
          FEISHU · 创作数据
        </p><h1>选题与项目</h1><p>飞书和 Studio 编辑同一份数据。制作版本、批准和发布记录仍在原工作台。</p>
      </div>
      <div class="creative-actions">
        <Button variant="outline" :disabled="loading" @click="refresh">
          {{ loading ? '读取中…' : '从飞书刷新' }}
        </Button>
        <Button v-if="data?.configured" variant="outline" :disabled="exporting || data.stale || !!error || status === 'pending'" @click="exportData">
          {{ exporting ? '导出中…' : '导出创作数据 JSON' }}
        </Button>
        <NuxtLink class="creative-link" to="/">
          原有制作工作台 ↗
        </NuxtLink>
      </div>
    </header>
    <p v-if="error" role="alert" class="creative-warning">
      <strong>读取失败</strong>{{ errorMessage }}<br>原有制作工作台仍可使用；这里显示空白不代表数据已删除。
    </p>
    <p v-if="data?.message" role="status" class="creative-warning">
      {{ data.message }}
    </p>
    <p v-if="data?.fetchedAt" class="creative-sync">
      上次完整读取：{{ data.fetchedAt }}{{ data.stale ? ' · 数据已过期，编辑暂停' : '' }}
    </p>
    <details class="creative-guide">
      <summary>如何使用与接入说明</summary>
      <p>新想法先建选题。关联项目与飞书创作笔记；需要制作时，在原工作台明确创建或关联企划。将记录设为“已归档”可隐藏，改回原阶段可恢复。</p>
      <p>首次接入需要服务端配置飞书应用凭据、专用 Base 和项目/选题两张表；当前未自动迁移旧数据。技术说明：docs/operations/feishu-creative-library.md。</p>
      <p>JSON 导出包含结构化记录及原始字段，不包含文档正文和媒体文件，不等于完整备份。编辑冲突时先比较远端内容；避免两个窗口同时改同一字段。</p>
      <p>也可直接在飞书新增：填写名称即可，阶段留空视为“备选”；业务 ID 由 Studio 首次保存时补写。不要重命名约定字段，其他自定义字段会保留。</p>
    </details>
    <p v-if="notice" role="status">
      {{ notice }}
    </p>
    <CreativeRecordEditor v-if="editor" :key="editor.id" v-bind="editor" :projects="data?.projects ?? []" :writable="canEdit" @saved="saved" @close="editor = undefined" />
    <template v-if="data?.configured">
      <div class="creative-toolbar">
        <label>查看<select v-model="kind" aria-label="查看"><option value="topics">选题看板</option><option value="projects">项目库</option></select></label>
        <label>搜索<input v-model="query" type="search" placeholder="名称或创作说明"></label>
        <label class="creative-check"><input v-model="showArchived" type="checkbox">显示已归档</label>
        <Button :disabled="!canEdit || !!editor" @click="edit()">
          新建{{ kind === 'topics' ? '选题' : '项目' }}
        </Button>
      </div>
      <div class="creative-board">
        <section v-for="column in columns" :key="column.stage" class="creative-column" :aria-label="column.stage">
          <h2>{{ column.stage }} <small>{{ column.rows.length }}</small></h2>
          <article v-for="row in column.rows" :key="row.id" class="creative-card">
            <h3>{{ row.title }}</h3><p>{{ row.description || '还没有创作说明' }}</p>
            <p v-if="row.projectId">
              项目：{{ data.projects.find(project => project.id === row.projectId)?.title }}
            </p>
            <p v-if="row.targetDate">
              计划：{{ row.targetDate }}
            </p>
            <div class="creative-actions">
              <Button variant="outline" :disabled="!canEdit || !!editor" @click="edit(row)">
                编辑
              </Button>
              <a v-if="row.url" :href="row.url" target="_blank" rel="noopener noreferrer">打开原文 ↗</a>
              <NuxtLink v-if="row.campaignId" :to="`/campaigns/${encodeURIComponent(row.campaignId)}`">
                制作企划 ↗
              </NuxtLink>
            </div>
          </article>
          <p v-if="!column.rows.length" class="creative-empty">
            暂无记录
          </p>
        </section>
      </div>
    </template>
  </main>
</template>

<style scoped>
.creative-workspace { display: grid; gap: 20px; min-width: 0; }
.creative-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: start; gap: 20px; }
.creative-header h1 { margin: 8px 0; font-size: clamp(24px, 3vw, 32px); font-weight: 650; }
.creative-header p, .creative-sync, .creative-guide p { color: var(--ink-soft); line-height: 1.8; }
.creative-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; }
.creative-link, .creative-actions a { color: var(--interactive-strong); min-height: 44px; display: inline-flex; align-items: center; }
.creative-warning { border-left: 3px solid var(--warning); padding: 12px; background: var(--surface); line-height: 1.8; overflow-wrap: anywhere; }
.creative-warning strong { margin-right: 8px; }
.creative-guide { padding: 16px; border: 1px solid var(--line); border-radius: var(--radius-panel); }
.creative-guide summary { cursor: pointer; min-height: 32px; }
.creative-toolbar { display: flex; align-items: end; flex-wrap: wrap; gap: 16px; }
.creative-toolbar label { display: grid; gap: 8px; font-size: var(--text-sm); }
.creative-toolbar :is(select, input[type='search']) { min-height: 44px; max-width: 100%; padding: 8px; background: var(--input-background); border: 1px solid var(--line-strong); border-radius: var(--radius-control); color: var(--ink); font-size: 16px; }
.creative-toolbar .creative-check { display: flex; align-items: center; min-height: 44px; }
.creative-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 16px; align-items: start; }
.creative-column { background: var(--surface-muted); padding: 14px; border-radius: var(--radius-panel); min-width: 0; }
.creative-column h2 { display: flex; justify-content: space-between; font-size: 15px; margin: 0 0 16px; }
.creative-column small { color: var(--ink-soft); }
.creative-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-control); padding: 16px; margin-top: 12px; overflow-wrap: anywhere; }
.creative-card h3 { margin: 0; font-size: 16px; }
.creative-card p { color: var(--ink-soft); font-size: var(--text-sm); line-height: 1.8; white-space: pre-line; }
.creative-empty { font-size: var(--text-sm); color: var(--ink-soft); }
:is(a, summary, input, select):focus-visible { outline: 2px solid var(--interactive); outline-offset: 3px; }
</style>
