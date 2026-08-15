<script setup lang="ts">
import type { Campaign, ContentSeries, PlatformId } from '@yunyoujun/studio-core'
import { Play, ShieldCheck } from '@lucide/vue'
import { PLATFORM_IDS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from '#imports'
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
  campaign?: Campaign
  open: boolean
  seriesOptions: ContentSeries[]
}

interface Emits {
  (event: 'started'): void
  (event: 'update:open', value: boolean): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const summary = shallowRef('')
const nextAction = shallowRef('核对项目事实并确定 60 秒演示路径')
const targetPlatforms = shallowRef<PlatformId[]>([])
const pending = shallowRef(false)
const errorMessage = shallowRef('')
const platformOptions = PLATFORM_IDS

const canSubmit = computed(() => Boolean(
  props.campaign
  && summary.value.trim()
  && nextAction.value.trim()
  && targetPlatforms.value.length
  && !pending.value,
))

watch(() => props.open, (open) => {
  if (!open || !props.campaign)
    return
  summary.value = ''
  nextAction.value = '核对项目事实并确定 60 秒演示路径'
  const series = props.seriesOptions.find(item => item.id === props.campaign?.series?.seriesId)
  targetPlatforms.value = series ? [...series.defaultPlatforms] : ['bilibili', 'douyin']
  errorMessage.value = ''
})

function setPlatform(platform: PlatformId, enabled: boolean): void {
  if (enabled && !targetPlatforms.value.includes(platform))
    targetPlatforms.value = [...targetPlatforms.value, platform]
  if (!enabled)
    targetPlatforms.value = targetPlatforms.value.filter(item => item !== platform)
}

async function submit(): Promise<void> {
  if (!props.campaign)
    return
  pending.value = true
  errorMessage.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/planning`, {
      body: {
        action: 'start',
        expectedRevision: props.campaign.revision,
        nextAction: nextAction.value,
        summary: summary.value,
        targetPlatforms: targetPlatforms.value,
      },
      method: 'PATCH',
    })
    emit('update:open', false)
    emit('started')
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
        <span class="dialog-signal"><Play :size="17" /></span>
        <DialogTitle>开始制作 {{ props.campaign?.title }}</DialogTitle>
        <DialogDescription>确认事实摘要、目标平台和唯一下一步后，宣传企划才会进入制作视图。</DialogDescription>
      </DialogHeader>
      <form class="studio-form" @submit.prevent="submit">
        <label>
          <span>经核对的内容摘要</span>
          <Textarea v-model="summary" required maxlength="600" rows="5" placeholder="只写已经能由项目、文档或你的确认支持的事实。" />
        </label>
        <label>
          <span>当前唯一下一步</span>
          <Input v-model="nextAction" required maxlength="240" />
        </label>
        <fieldset class="platform-fieldset">
          <legend>目标平台</legend>
          <label v-for="platform in platformOptions" :key="platform" class="platform-option">
            <Checkbox
              :model-value="targetPlatforms.includes(platform)"
              @update:model-value="value => setPlatform(platform, value === true)"
            />
            <PlatformLabel :platform="platform" />
          </label>
        </fieldset>
        <div class="start-gate-note">
          <ShieldCheck :size="17" />
          <p>启动后会创建平台待准备记录；候选池中的排序信息会被清除，栏目期数在此时分配。</p>
        </div>
        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="emit('update:open', false)">
            取消
          </Button>
          <Button type="submit" :disabled="!canSubmit">
            <Play :size="16" />{{ pending ? '正在启动' : '确认并开始制作' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.start-gate-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--ink-soft);
  background: var(--control-background);
}

.start-gate-note p {
  margin: 0;
  font-size: 0.66rem;
  line-height: 1.6;
}
</style>
