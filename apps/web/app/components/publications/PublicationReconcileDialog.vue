<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { resolveBilibiliVideoUrl } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from 'vue'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog'
import { Input } from '../ui/input'

const props = defineProps<{ campaign: Campaign }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { required: true })
const url = shallowRef('')
const publishedAt = shallowRef('')
const checked = shallowRef(false)
const { errorMessage, pending, run } = useWorkbenchMutation()
const valid = computed(() => checked.value && Boolean(resolveBilibiliVideoUrl(url.value)) && Number.isFinite(Date.parse(publishedAt.value)))
watch(open, (value) => {
  if (!value)
    return
  url.value = ''
  checked.value = false
  const date = new Date()
  publishedAt.value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
})
async function save(): Promise<void> {
  if (!valid.value)
    return
  const result = await run(() => $fetch(`/api/campaigns/${props.campaign.id}/publications/bilibili/reconcile`, {
    method: 'POST',
    body: {
      confirmation: 'record-existing-bilibili-publication',
      expectedRevision: props.campaign.revision,
      publishedAt: new Date(publishedAt.value).toISOString(),
      url: url.value.trim(),
    },
  }))
  if (result) {
    open.value = false
    emit('saved')
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>登记已发布的 B 站视频</DialogTitle>
        <DialogDescription>先核对公开页面与当前发布包。登记后锁定此版本，再补齐归档。</DialogDescription>
      </DialogHeader>
      <form id="publication-reconcile" class="gap-4 grid" @submit.prevent="save">
        <label>公开视频链接<Input v-model="url" type="url" required placeholder="https://www.bilibili.com/video/BV…" /></label>
        <label>实际发布时间<Input v-model="publishedAt" type="datetime-local" required /></label>
        <label class="flex gap-2"><input v-model="checked" type="checkbox">已核对账号、公开视频、文案和素材与当前发布包一致</label>
        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
      </form>
      <DialogFooter>
        <Button type="submit" form="publication-reconcile" :disabled="pending || !valid">
          {{ pending ? '正在登记' : '登记发布结果' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
