<script setup lang="ts">
import type { Campaign, ContentSeries, StudioProject } from '@yunyoujun/studio-core'
import { Plus, RadioTower } from '@lucide/vue'
import { getCampaignProjectId } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from '#imports'
import { getApiErrorMessage } from '../utils/api-errors'
import { Button } from './ui/button'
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
  projects: StudioProject[]
  seriesOptions: ContentSeries[]
}

interface Emits {
  (event: 'created'): void
  (event: 'update:open', value: boolean): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const projectMode = shallowRef<'existing' | 'new'>(props.projects.length ? 'existing' : 'new')
const projectId = shallowRef(props.projects[0]?.id ?? '')
const projectTitle = shallowRef('')
const projectUrl = shallowRef('')
const title = shallowRef('')
const promotionReason = shallowRef('')
const targetDate = shallowRef('')
const seriesId = shallowRef(props.initialSeriesId ?? '')
const sourceCampaignId = shallowRef('')
const pending = shallowRef(false)
const errorMessage = shallowRef('')

const sourceCampaignOptions = computed(() => {
  if (!projectId.value)
    return []
  return props.campaignOptions.filter(campaign => getCampaignProjectId(campaign) === projectId.value)
})

const canSubmit = computed(() => {
  const hasProject = projectMode.value === 'existing'
    ? Boolean(projectId.value)
    : Boolean(projectTitle.value.trim() && projectUrl.value.trim())
  return hasProject && Boolean(title.value.trim() && promotionReason.value.trim()) && !pending.value
})

watch(() => props.open, (open) => {
  if (!open)
    return
  projectMode.value = props.projects.length ? 'existing' : 'new'
  projectId.value = props.projects[0]?.id ?? ''
  seriesId.value = props.initialSeriesId ?? ''
})

watch(projectId, () => {
  if (!sourceCampaignOptions.value.some(campaign => campaign.id === sourceCampaignId.value))
    sourceCampaignId.value = ''
})

function close(): void {
  emit('update:open', false)
}

function reset(): void {
  projectTitle.value = ''
  projectUrl.value = ''
  title.value = ''
  promotionReason.value = ''
  targetDate.value = ''
  sourceCampaignId.value = ''
}

async function submit(): Promise<void> {
  pending.value = true
  errorMessage.value = ''
  try {
    await $fetch('/api/campaigns', {
      body: {
        kind: 'candidate',
        project: projectMode.value === 'existing'
          ? { projectId: projectId.value }
          : { canonicalUrl: projectUrl.value, title: projectTitle.value },
        promotionReason: promotionReason.value,
        ...(seriesId.value ? { seriesId: seriesId.value } : {}),
        ...(sourceCampaignId.value ? { sourceCampaignId: sourceCampaignId.value } : {}),
        ...(targetDate.value ? { targetDate: targetDate.value } : {}),
        title: title.value,
      },
      method: 'POST',
    })
    reset()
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
        <DialogTitle>添加宣传企划</DialogTitle>
        <DialogDescription>先记录项目、宣传主题和理由；进入制作时再确认事实摘要、平台与下一步。</DialogDescription>
      </DialogHeader>

      <form class="studio-form" @submit.prevent="submit">
        <fieldset v-if="props.projects.length" class="project-mode-fieldset">
          <legend>关联项目</legend>
          <label><input v-model="projectMode" type="radio" value="existing">选择已有项目</label>
          <label><input v-model="projectMode" type="radio" value="new">建立新项目</label>
        </fieldset>

        <label v-if="projectMode === 'existing' && props.projects.length">
          <span>项目</span>
          <select v-model="projectId" class="ui-select focus-ring" required>
            <option v-for="project in props.projects" :key="project.id" :value="project.id">
              {{ project.title }} · {{ project.canonicalUrl }}
            </option>
          </select>
        </label>
        <template v-else>
          <label>
            <span>项目名称</span>
            <Input v-model="projectTitle" required maxlength="160" placeholder="例如：RepoEye" />
          </label>
          <label>
            <span>项目 / 仓库链接</span>
            <Input v-model="projectUrl" required type="url" placeholder="https://github.com/..." />
          </label>
        </template>

        <label>
          <span>宣传主题</span>
          <Input v-model="title" required maxlength="160" placeholder="例如：用真实仓库演示一次风险扫描" />
        </label>
        <label>
          <span>宣传理由</span>
          <Textarea v-model="promotionReason" required maxlength="600" rows="4" placeholder="为什么值得宣传？为什么是现在？" />
        </label>
        <label>
          <span>目标日期（可选）</span>
          <Input v-model="targetDate" type="date" />
        </label>
        <label v-if="props.seriesOptions.length">
          <span>所属栏目（可选，期数在开始制作时分配）</span>
          <select v-model="seriesId" class="ui-select focus-ring">
            <option value="">独立宣传企划</option>
            <option v-for="series in props.seriesOptions" :key="series.id" :value="series.id">
              {{ series.title }} · {{ series.tagline }}
            </option>
          </select>
        </label>
        <label v-if="sourceCampaignOptions.length">
          <span>复用同项目内容来源（可选）</span>
          <select v-model="sourceCampaignId" class="ui-select focus-ring">
            <option value="">建立新的事实来源</option>
            <option v-for="campaign in sourceCampaignOptions" :key="campaign.id" :value="campaign.id">
              {{ campaign.title }} · SOURCE REV {{ campaign.content?.sourceRevision ?? campaign.revision }}
            </option>
          </select>
        </label>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>

        <DialogFooter>
          <Button type="button" variant="ghost" @click="close">
            取消
          </Button>
          <Button type="submit" :disabled="!canSubmit">
            <Plus :size="16" />{{ pending ? '正在同步' : '加入候选池' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.project-mode-fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
}

.project-mode-fieldset legend {
  padding: 0 6px;
  color: var(--ink-faint);
  font-size: 0.62rem;
}

.project-mode-fieldset label {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--ink-soft);
  font-size: 0.68rem;
}
</style>
