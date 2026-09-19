<script setup lang="ts">
import type { CreativeFields, CreativeKind, CreativeRecord } from '../../../shared/creative-library-types'
import { $fetch } from 'ofetch'
import { computed, onMounted, onUnmounted, reactive, shallowRef } from 'vue'
import { onBeforeRouteLeave } from '#imports'
import { CREATIVE_STAGES, emptyCreativeFields } from '#shared/creative-library'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Button } from '../ui/button'

const props = defineProps<{ kind: CreativeKind, record?: CreativeRecord, id: string, projects: CreativeRecord[], writable: boolean }>()
const emit = defineEmits<{ saved: [record: CreativeRecord], close: [] }>()
const fields = reactive<CreativeFields>(props.record ? toFields(props.record) : emptyCreativeFields(props.id))
const baseline = shallowRef(JSON.stringify(fields))
const dirty = computed(() => JSON.stringify(fields) !== baseline.value)
const version = shallowRef(props.record?.version)
const pending = shallowRef(false)
const error = shallowRef('')
const remote = shallowRef<CreativeRecord>()
const confirmingClose = shallowRef(false)
const activeProjects = computed(() => props.projects.filter(project => project.stage !== '已归档' || project.id === fields.projectId))

function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value || pending.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onUnmounted(() => window.removeEventListener('beforeunload', beforeUnload))
onBeforeRouteLeave(() => {
  if (pending.value)
    return false
  if (dirty.value) {
    error.value = '当前输入尚未保存，请先保存或关闭编辑，再离开页面。'
    return false
  }
})
function close() {
  if (pending.value)
    return
  if (dirty.value)
    confirmingClose.value = true
  else
    emit('close')
}

function toFields(record: CreativeRecord): CreativeFields {
  const { recordId: _recordId, version: _version, ...value } = record
  return value
}
function useRemote() {
  if (!remote.value)
    return
  Object.assign(fields, toFields(remote.value))
  baseline.value = JSON.stringify(fields)
  version.value = remote.value.version
  remote.value = undefined
  error.value = ''
}
async function save() {
  if (pending.value || !props.writable)
    return
  pending.value = true
  error.value = ''
  try {
    const saved = await $fetch<CreativeRecord>('/api/creative-library', {
      method: 'POST',
      retry: 0,
      timeout: 60_000,
      body: { kind: props.kind, fields, ...(props.record ? { recordId: props.record.recordId, expectedVersion: version.value } : {}) },
    })
    baseline.value = JSON.stringify(fields)
    emit('saved', saved)
  }
  catch (cause: any) {
    error.value = getApiErrorMessage(cause)
    remote.value = cause?.data?.data?.current
  }
  finally { pending.value = false }
}
</script>

<template>
  <section class="creative-editor" aria-labelledby="creative-editor-title">
    <h2 id="creative-editor-title">
      {{ record ? '编辑' : '新建' }}{{ kind === 'projects' ? '项目' : '选题' }}
    </h2>
    <p>保存到飞书。创作阶段不触发生成、批准或发布。业务 ID：{{ fields.id }}</p>
    <form class="editor-fields" @submit.prevent="save">
      <fieldset :disabled="pending || !writable">
        <label>名称<input v-model="fields.title" required maxlength="200"></label>
        <label>创作说明<textarea v-model="fields.description" rows="4" maxlength="8000" /></label>
        <label>文档或项目链接<input v-model="fields.url" type="url" placeholder="https://…" maxlength="2048"></label>
        <label v-if="kind === 'topics'">关联项目<select v-model="fields.projectId" aria-label="关联项目"><option value="">暂不关联</option><option v-for="project in activeProjects" :key="project.id" :value="project.id">{{ project.title }}</option></select></label>
        <div class="editor-pair">
          <label>创作阶段<select v-model="fields.stage" aria-label="创作阶段"><option v-for="stage in CREATIVE_STAGES" :key="stage" :value="stage">{{ stage }}</option></select></label>
          <label>计划日期<input v-model="fields.targetDate" type="date"></label>
        </div>
        <label>Studio 企划 ID（可选）<input v-model="fields.campaignId" maxlength="200" placeholder="填写现有企划 ID；仅建立跳转，不自动创建或改变企划"></label>
      </fieldset>
      <div v-if="error" role="alert" class="editor-error">
        <p>{{ error }} 本地输入未清空。</p>
        <template v-if="remote">
          <h3>飞书当前内容</h3>
          <pre>{{ toFields(remote) }}</pre>
          <Button type="button" variant="outline" @click="useRemote">
            放弃本地输入，载入远端版本
          </Button>
        </template>
      </div>
      <div class="editor-actions">
        <Button type="submit" :disabled="pending || !writable || !!remote">
          {{ pending ? '正在保存并核对…' : '保存到飞书' }}
        </Button>
        <Button type="button" variant="outline" :disabled="pending" @click="close">
          关闭编辑（放弃未保存内容）
        </Button>
      </div>
      <div v-if="confirmingClose" class="editor-error" role="alert">
        <p>尚未保存的输入将丢失。确定关闭编辑？</p>
        <div class="editor-actions">
          <Button type="button" variant="outline" :disabled="pending" @click="confirmingClose = false">
            继续编辑
          </Button>
          <Button type="button" variant="outline" :disabled="pending" @click="emit('close')">
            确认放弃输入
          </Button>
        </div>
      </div>
    </form>
  </section>
</template>

<style scoped>
.creative-editor { padding: 24px; border: 1px solid var(--line); background: var(--surface); border-radius: var(--radius-panel); }
.creative-editor h2 { margin: 0 0 12px; }
.creative-editor p { color: var(--ink-soft); overflow-wrap: anywhere; line-height: 1.7; }
.editor-fields, .editor-fields fieldset { display: grid; gap: 16px; }
.editor-fields fieldset { min-width: 0; border: 0; padding: 0; margin: 0; }
.editor-fields label { display: grid; gap: 8px; font-size: var(--text-sm); }
.editor-fields :is(input, textarea, select) { width: 100%; min-width: 0; min-height: 44px; padding: 10px; border: 1px solid var(--line-strong); border-radius: var(--radius-control); background: var(--input-background); color: var(--ink); font: inherit; font-size: 16px; }
.editor-fields :is(input, textarea, select):focus-visible { outline: 2px solid var(--interactive); outline-offset: 2px; }
.editor-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.editor-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.editor-error { border-left: 3px solid var(--danger); padding-left: 16px; }
.editor-error pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--text-xs); }
@media (max-width: 600px) { .creative-editor { padding: 16px; } .editor-pair { grid-template-columns: 1fr; } }
</style>
