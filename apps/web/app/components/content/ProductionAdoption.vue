<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, ref, shallowRef, watch } from 'vue'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'

const props = defineProps<{ campaign: Campaign }>()
const emit = defineEmits<{ changed: [] }>()
const open = shallowRef(false)
const labels = { brief: 'Brief', script: '脚本', storyboard: '分镜' }
const fields = ['brief', 'script', 'storyboard'] as const
const form = ref({ brief: '', script: '', storyboard: '', url: '', version: '', retrievedAt: '' })
const preview = shallowRef<{ proposalHash: string, changes: Array<{ kind: keyof typeof labels, before: string, after: string, changed: boolean }> }>()
const { errorMessage, pending, run } = useWorkbenchMutation()
const ready = computed(() => fields.every(kind => form.value[kind].trim()) && form.value.url && form.value.retrievedAt)

watch(() => props.campaign.revision, () => {
  preview.value = undefined
})
watch(form, () => {
  preview.value = undefined
}, { deep: true })

function start() {
  form.value = {
    brief: props.campaign.content?.brief.markdown ?? '',
    script: props.campaign.content?.script.markdown ?? '',
    storyboard: props.campaign.content?.storyboard.markdown ?? '',
    url: props.campaign.content?.script.provenance?.url ?? '',
    version: '',
    retrievedAt: '',
  }
  preview.value = undefined
  open.value = true
}

async function submit(mode: 'preview' | 'apply') {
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
  <section class="control-panel adoption-panel">
    <h3>采用制作稿</h3>
    <p>从已读取的飞书笔记或其他原稿粘贴本次采用的内容，核对差异后保存为制作版本。</p>
    <Button v-if="!open" variant="outline" @click="start">
      整理采用内容
    </Button>
    <form v-else class="adoption-form" @submit.prevent="submit('preview')">
      <label>原稿链接<Input v-model="form.url" required type="url" :disabled="pending" /></label>
      <label>原稿版本（可选）<Input v-model="form.version" maxlength="160" :disabled="pending" /></label>
      <label>实际读取时间<Input v-model="form.retrievedAt" required type="datetime-local" :disabled="pending" /></label>
      <label v-for="kind in fields" :key="kind">{{ labels[kind] }}<Textarea v-model="form[kind]" required maxlength="100000" rows="6" :disabled="pending" /></label>
      <div class="adoption-actions">
        <Button type="submit" :disabled="pending || !ready">
          预览采用差异
        </Button>
        <Button type="button" variant="ghost" :disabled="pending" @click="open = false">
          取消
        </Button>
      </div>
      <div v-if="preview" class="adoption-diff">
        <p>保存会撤销未发布内容的旧审批；已有视频保留为待重新确认的草稿。</p>
        <details v-for="change in preview.changes" :key="change.kind" :open="change.changed">
          <summary>{{ labels[change.kind] }} · {{ change.changed ? '有变更' : '未变更' }}</summary>
          <div class="diff-columns">
            <div><strong>当前制作稿</strong><pre>{{ change.before || '尚无内容' }}</pre></div><div><strong>本次采用稿</strong><pre>{{ change.after }}</pre></div>
          </div>
        </details>
        <Button type="button" :disabled="pending" @click="submit('apply')">
          确认采用并保存制作版本
        </Button>
      </div>
    </form>
    <p v-if="errorMessage" role="alert">
      {{ errorMessage }}
    </p>
  </section>
</template>

<style scoped>
.adoption-panel { margin-bottom: 16px; }
.adoption-form, .adoption-form label, .adoption-diff { display: grid; gap: 12px; }
.adoption-actions { display: flex; gap: 8px; }
.diff-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.diff-columns > div { min-width: 0; padding: 12px; border: 1px solid var(--line); }
.diff-columns pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 400px; overflow: auto; font: inherit; }
@media (max-width: 760px) { .diff-columns { grid-template-columns: 1fr; } }
</style>
