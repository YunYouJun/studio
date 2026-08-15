<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { Save } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Input } from '../ui/input'
import { Textarea } from '../ui/textarea'

interface Props {
  campaign?: Campaign
  open: boolean
}

interface Emits {
  (event: 'saved'): void
  (event: 'update:open', value: boolean): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const title = shallowRef('')
const promotionReason = shallowRef('')
const targetDate = shallowRef('')
const pending = shallowRef(false)
const errorMessage = shallowRef('')

const canSubmit = computed(() => Boolean(title.value.trim() && promotionReason.value.trim() && !pending.value))

watch(() => props.open, (open) => {
  if (!open || !props.campaign)
    return
  title.value = props.campaign.title
  promotionReason.value = props.campaign.promotionReason ?? ''
  targetDate.value = props.campaign.targetDate ?? ''
  errorMessage.value = ''
})

async function submit(): Promise<void> {
  if (!props.campaign)
    return
  pending.value = true
  errorMessage.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/planning`, {
      body: {
        action: 'update',
        expectedRevision: props.campaign.revision,
        promotionReason: promotionReason.value,
        targetDate: targetDate.value || null,
        title: title.value,
      },
      method: 'PATCH',
    })
    emit('update:open', false)
    emit('saved')
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="value => emit('update:open', value)">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>编辑宣传企划</DialogTitle>
        <DialogDescription>修改主题、宣传理由或辅助目标日期，不会改变队列顺序。</DialogDescription>
      </DialogHeader>
      <form class="studio-form" @submit.prevent="submit">
        <label><span>宣传主题</span><Input v-model="title" required maxlength="160" /></label>
        <label><span>宣传理由</span><Textarea v-model="promotionReason" required maxlength="600" rows="5" /></label>
        <label><span>目标日期（可选）</span><Input v-model="targetDate" type="date" /></label>
        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="emit('update:open', false)">
            取消
          </Button>
          <Button type="submit" :disabled="!canSubmit">
            <Save :size="16" />{{ pending ? '正在保存' : '保存企划' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
