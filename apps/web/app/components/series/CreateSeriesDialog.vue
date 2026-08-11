<script setup lang="ts">
import type { PlatformId } from '@yunyoujun/studio-core'
import { LibraryBig, Plus } from '@lucide/vue'
import { PLATFORM_IDS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { shallowRef } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import PlatformLabel from '../PlatformLabel.vue'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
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
  open: boolean
}

interface Emits {
  'created': []
  'update:open': [value: boolean]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const title = shallowRef('')
const tagline = shallowRef('')
const summary = shallowRef('')
const nextAction = shallowRef('选择第一期项目并确认核心演示路径')
const defaultPlatforms = shallowRef<PlatformId[]>(['bilibili', 'douyin'])
const pending = shallowRef(false)
const errorMessage = shallowRef('')
const platformOptions = PLATFORM_IDS

function setPlatform(platform: PlatformId, enabled: boolean): void {
  if (enabled && !defaultPlatforms.value.includes(platform))
    defaultPlatforms.value = [...defaultPlatforms.value, platform]
  if (!enabled)
    defaultPlatforms.value = defaultPlatforms.value.filter(item => item !== platform)
}

function close(): void {
  emit('update:open', false)
}

async function submit(): Promise<void> {
  pending.value = true
  errorMessage.value = ''
  try {
    await $fetch('/api/series', {
      body: {
        defaultPlatforms: defaultPlatforms.value,
        nextAction: nextAction.value,
        summary: summary.value,
        tagline: tagline.value,
        title: title.value,
      },
      method: 'POST',
    })
    title.value = ''
    tagline.value = ''
    summary.value = ''
    emit('created')
    close()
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
    <DialogContent class="campaign-dialog">
      <DialogHeader>
        <span class="dialog-signal"><LibraryBig :size="17" /></span>
        <DialogTitle>建立内容专栏</DialogTitle>
        <DialogDescription>专栏固定长期定位与默认平台；每个内容项目只记录所属专栏和期数。</DialogDescription>
      </DialogHeader>

      <form class="studio-form" @submit.prevent="submit">
        <label><span>专栏名称</span><Input v-model="title" required maxlength="160" placeholder="例如：小云梦工坊" /></label>
        <label><span>一句话主张</span><Input v-model="tagline" required maxlength="160" placeholder="把奇怪的想法，做成好玩的网站" /></label>
        <label><span>专栏定位</span><Textarea v-model="summary" required maxlength="600" rows="4" /></label>
        <label><span>当前唯一下一步</span><Input v-model="nextAction" required maxlength="240" /></label>

        <fieldset class="platform-fieldset">
          <legend>默认平台</legend>
          <label v-for="platform in platformOptions" :key="platform" class="platform-option">
            <Checkbox
              :model-value="defaultPlatforms.includes(platform)"
              @update:model-value="value => setPlatform(platform, value === true)"
            />
            <PlatformLabel :platform="platform" />
          </label>
        </fieldset>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>

        <DialogFooter>
          <Button type="button" variant="ghost" @click="close">
            取消
          </Button>
          <Button type="submit" :disabled="pending || defaultPlatforms.length === 0">
            <Plus :size="16" />{{ pending ? '正在同步' : '创建并同步' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
