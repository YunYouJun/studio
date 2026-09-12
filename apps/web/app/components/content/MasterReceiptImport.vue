<script setup lang="ts">
import { $fetch } from 'ofetch'
import { shallowRef } from 'vue'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'

const props = defineProps<{ campaignId: string }>()
const emit = defineEmits<{ changed: [] }>()
const file = shallowRef<File>()
const success = shallowRef(false)
const { errorMessage, pending, run } = useWorkbenchMutation()

async function importReceipt() {
  const selected = file.value
  if (!selected || pending.value)
    return
  success.value = false
  const result = await run(async () => {
    if (selected.size > 1024 * 1024)
      throw new Error('回执须为小于 1 MiB 的 JSON 文件，只包含文稿与素材引用。')
    const body: unknown = JSON.parse(await selected.text())
    return $fetch(`/api/campaigns/${encodeURIComponent(props.campaignId)}/master/import`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })
  })
  if (result) {
    success.value = true
    file.value = undefined
    emit('changed')
  }
}
</script>

<template>
  <section class="control-panel">
    <h3>导入母版回执</h3>
    <p>一次同步脚本、分镜、母版及音轨、字幕、封面素材引用。导入会创建新的来源版本，旧平台包需重新审阅。</p>
    <input type="file" accept=".json,application/json" aria-label="选择母版回执 JSON" :disabled="pending" @change="file = ($event.target as HTMLInputElement).files?.[0]">
    <Button :disabled="pending || !file" @click="importReceipt">
      {{ pending ? '正在导入…' : '导入回执' }}
    </Button>
    <p v-if="errorMessage" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="success" role="status">
      母版回执已导入。
    </p>
  </section>
</template>
