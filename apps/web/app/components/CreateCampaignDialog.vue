<script setup lang="ts">
import type { Campaign, ContentSeries, PlatformId } from '@yunyoujun/studio-core'
import { Plus, RadioTower } from '@lucide/vue'
import { PLATFORM_IDS, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { shallowRef, watch } from '#imports'
import { getApiErrorMessage } from '../utils/api-errors'
import PlatformLabel from './PlatformLabel.vue'
import { Button } from './ui/button'
import { Checkbox } from './ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'

interface Props {
  campaignOptions: Campaign[]
  initialSeriesId?: string
  open: boolean
  seriesOptions: ContentSeries[]
}

interface Emits {
  (event: 'created'): void
  (event: 'update:open', value: boolean): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const title = shallowRef('')
const summary = shallowRef('')
const projectUrl = shallowRef('')
const nextAction = shallowRef('确定内容角度并生成 45 秒分镜')
const targetPlatforms = shallowRef<PlatformId[]>(['bilibili', 'douyin'])
const seriesId = shallowRef(props.initialSeriesId ?? '')
const sourceCampaignId = shallowRef('')
const publishSequentially = shallowRef(false)
const pending = shallowRef(false)
const errorMessage = shallowRef('')
const platformOptions = PLATFORM_IDS

watch(() => props.open, (open) => {
  if (!open)
    return
  seriesId.value = props.initialSeriesId ?? ''
  applySeriesDefaults(seriesId.value)
})

function applySeriesDefaults(value: string): void {
  const series = props.seriesOptions.find(item => item.id === value)
  if (series)
    targetPlatforms.value = [...series.defaultPlatforms]
}

function setPlatform(platform: PlatformId, enabled: boolean): void {
  if (enabled && !targetPlatforms.value.includes(platform))
    targetPlatforms.value = [...targetPlatforms.value, platform]
  if (!enabled)
    targetPlatforms.value = targetPlatforms.value.filter(item => item !== platform)
}

function close(): void {
  emit('update:open', false)
}

async function submit(): Promise<void> {
  pending.value = true
  errorMessage.value = ''
  try {
    await $fetch('/api/campaigns', {
      body: {
        nextAction: nextAction.value,
        projectUrl: projectUrl.value,
        ...(seriesId.value ? { seriesId: seriesId.value } : {}),
        ...(sourceCampaignId.value ? { sourceCampaignId: sourceCampaignId.value } : {}),
        publishSequentially: publishSequentially.value,
        summary: summary.value,
        targetPlatforms: targetPlatforms.value,
        title: title.value,
      },
      method: 'POST',
    })
    title.value = ''
    summary.value = ''
    projectUrl.value = ''
    sourceCampaignId.value = ''
    publishSequentially.value = false
    close()
    emit('created')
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
        <span class="dialog-signal"><RadioTower :size="17" /></span>
        <DialogTitle>建立内容项目</DialogTitle>
        <DialogDescription>先固定事实来源、目标平台和唯一下一步；文案与发布包稍后交给 skill。</DialogDescription>
      </DialogHeader>

      <form class="studio-form" @submit.prevent="submit">
        <label>
          <span>项目名称</span>
          <Input v-model="title" required maxlength="160" placeholder="例如：Studio 工作台首次实战" />
        </label>
        <label>
          <span>项目 / 仓库链接</span>
          <Input v-model="projectUrl" required type="url" placeholder="https://github.com/..." />
        </label>
        <label>
          <span>内容事实摘要</span>
          <Textarea v-model="summary" required maxlength="600" rows="4" placeholder="它解决什么问题？准备展示哪一个真实场景？" />
        </label>
        <label>
          <span>当前唯一下一步</span>
          <Input v-model="nextAction" required maxlength="240" />
        </label>
        <label v-if="props.seriesOptions.length">
          <span>所属专栏（可选）</span>
          <select v-model="seriesId" class="ui-select focus-ring" @change="applySeriesDefaults(seriesId)">
            <option value="">独立内容项目</option>
            <option v-for="series in props.seriesOptions" :key="series.id" :value="series.id">
              {{ series.title }} · {{ series.tagline }}
            </option>
          </select>
        </label>
        <label v-if="props.campaignOptions.length">
          <span>复用内容来源（可选）</span>
          <select v-model="sourceCampaignId" class="ui-select focus-ring">
            <option value="">建立新的事实来源</option>
            <option v-for="campaign in props.campaignOptions" :key="campaign.id" :value="campaign.id">
              {{ campaign.title }} · SOURCE REV {{ campaign.content?.sourceRevision ?? campaign.revision }}
            </option>
          </select>
        </label>

        <fieldset class="platform-fieldset">
          <legend>首发平台</legend>
          <label v-for="platform in platformOptions" :key="platform" class="platform-option">
            <Checkbox
              :model-value="targetPlatforms.includes(platform)"
              @update:model-value="value => setPlatform(platform, value === true)"
            />
            <PlatformLabel :platform="platform" />
          </label>
        </fieldset>

        <label class="sequential-publishing-option">
          <Checkbox v-model="publishSequentially" />
          <span>
            <strong>按选择顺序逐个平台发布</strong>
            <small>{{ targetPlatforms.map(platform => PLATFORM_LABELS[platform]).join(' → ') }}</small>
          </span>
        </label>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>

        <DialogFooter>
          <Button type="button" variant="ghost" @click="close">
            取消
          </Button>
          <Button type="submit" :disabled="pending || targetPlatforms.length === 0">
            <Plus :size="16" />
            {{ pending ? '正在同步' : '创建并同步' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
