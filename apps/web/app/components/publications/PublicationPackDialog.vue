<script setup lang="ts">
import type { Campaign, PlatformId } from '@yunyoujun/studio-core'
import { FileText, Save } from '@lucide/vue'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { $fetch, computed, shallowRef, watch } from '#imports'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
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
  campaign: Campaign
  platform: PlatformId
}

interface Emits {
  saved: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const open = defineModel<boolean>('open', { required: true })

const title = shallowRef('')
const body = shallowRef('')
const summary = shallowRef('')
const coverText = shallowRef('')
const coverProjectRef = shallowRef('')
const ctaUrl = shallowRef('')
const artifactRef = shallowRef('')
const tags = shallowRef('')
const assetIds = shallowRef<string[]>([])
const { errorMessage, pending, run } = useWorkbenchMutation()

const publication = computed(() => props.campaign.publications.find(candidate => candidate.platform === props.platform))

watch([open, publication], ([isOpen, current]) => {
  if (!isOpen)
    return
  title.value = current?.pack?.title ?? ''
  body.value = current?.pack?.body ?? ''
  summary.value = current?.pack?.summary ?? ''
  coverText.value = current?.pack?.coverText ?? ''
  coverProjectRef.value = current?.pack?.coverProjectRef ?? ''
  ctaUrl.value = current?.pack?.ctaUrl ?? ''
  artifactRef.value = current?.pack?.artifactRef ?? ''
  tags.value = current?.pack?.tags.join(', ') ?? ''
  assetIds.value = current?.pack?.assetIds ?? []
}, { immediate: true })

function setAsset(assetId: string, enabled: boolean): void {
  if (enabled && !assetIds.value.includes(assetId))
    assetIds.value = [...assetIds.value, assetId]
  if (!enabled)
    assetIds.value = assetIds.value.filter(candidate => candidate !== assetId)
}

async function submit(): Promise<void> {
  const result = await run(() => $fetch(`/api/campaigns/${props.campaign.id}/publications/${props.platform}/pack`, {
    body: {
      ...(artifactRef.value ? { artifactRef: artifactRef.value } : {}),
      assetIds: assetIds.value,
      body: body.value,
      ...(coverText.value ? { coverText: coverText.value } : {}),
      ...(coverProjectRef.value ? { coverProjectRef: coverProjectRef.value } : {}),
      ...(ctaUrl.value ? { ctaUrl: ctaUrl.value } : {}),
      expectedRevision: props.campaign.revision,
      summary: summary.value,
      tags: tags.value.split(',').map(tag => tag.trim()).filter(Boolean),
      title: title.value,
    },
    method: 'PUT',
  }))
  if (!result)
    return

  open.value = false
  emit('saved')
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="publication-pack-dialog">
      <DialogHeader>
        <span class="dialog-signal"><FileText :size="17" /></span>
        <DialogTitle>准备 {{ PLATFORM_LABELS[props.platform] }} 发布包</DialogTitle>
        <DialogDescription>保存后内容会生成 SHA-256；任何再次编辑都会撤销既有批准。</DialogDescription>
      </DialogHeader>

      <form class="studio-form publication-pack-form" @submit.prevent="submit">
        <label>
          <span>标题 / Hook</span>
          <Input v-model="title" required maxlength="240" />
        </label>
        <label>
          <span>正文 / Caption</span>
          <Textarea v-model="body" required maxlength="10000" rows="8" />
        </label>
        <label>
          <span>审批摘要</span>
          <Textarea v-model="summary" required maxlength="600" rows="3" placeholder="说明这版表达、素材与仍需确认的事项" />
        </label>
        <div class="publication-pack-grid">
          <label>
            <span>封面文案（可选）</span>
            <Input v-model="coverText" maxlength="160" />
          </label>
          <label>
            <span>封面项目引用（可选）</span>
            <Input v-model="coverProjectRef" maxlength="2048" placeholder="https://…/cover.json 或 drive://…" />
          </label>
          <label>
            <span>CTA URL（可选）</span>
            <Input v-model="ctaUrl" type="url" />
          </label>
          <label>
            <span>标签，逗号分隔</span>
            <Input v-model="tags" placeholder="开源, CSS, Vue" />
          </label>
          <label>
            <span>外部产物引用（可选）</span>
            <Input v-model="artifactRef" placeholder="drive://... 或 receipt://..." />
          </label>
        </div>

        <fieldset class="pack-assets">
          <legend>绑定素材</legend>
          <p v-if="!props.campaign.assets.length">
            当前项目没有素材；纯文本平台可以继续保存。
          </p>
          <label v-for="asset in props.campaign.assets" :key="asset.assetId">
            <Checkbox
              :model-value="assetIds.includes(asset.assetId)"
              @update:model-value="value => setAsset(asset.assetId, value === true)"
            />
            <span>{{ asset.label }} · {{ asset.kind }}</span>
            <code>{{ asset.sha256?.slice(0, 12) }}…</code>
          </label>
        </fieldset>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="open = false">
            取消
          </Button>
          <Button type="submit" :disabled="pending">
            <Save :size="16" />{{ pending ? '正在固定内容' : '保存并请求审批' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
