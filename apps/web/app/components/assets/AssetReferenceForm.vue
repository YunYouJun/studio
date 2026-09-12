<script setup lang="ts">
import type { AssetKind, Campaign } from '@yunyoujun/studio-core'
import { Link2, Plus } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from '#imports'
import { STUDIO_DRIVE_MAX_UPLOAD_BYTES } from '../../../config/drive-upload'
import { studioUploadContentType, useDriveUpload } from '../../composables/useDriveUpload'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

interface Props {
  campaigns: Campaign[]
}

interface Emits {
  attached: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const campaignId = shallowRef(props.campaigns[0]?.id ?? '')
const assetId = shallowRef('')
const kind = shallowRef<AssetKind>('video')
const label = shallowRef('')
const sha256 = shallowRef('')
const selectedFile = shallowRef<File>()
const { errorMessage, pending, run } = useWorkbenchMutation()
const driveUpload = useDriveUpload(() => `asset:${campaignId.value}`)
const uploadCapacityError = computed(() => selectedFile.value && selectedFile.value.size > STUDIO_DRIVE_MAX_UPLOAD_BYTES
  ? '文件超出 COS 单对象上限。'
  : '')

watch(driveUpload.restored, (result) => {
  if (result) {
    assetId.value = result.assetId
    sha256.value = result.sha256
    label.value ||= driveUpload.recoveryName.value
  }
})

watch(() => props.campaigns, (campaigns) => {
  if (!campaigns.some(campaign => campaign.id === campaignId.value))
    campaignId.value = campaigns[0]?.id ?? ''
}, { deep: false })

function selectKind(event: Event): void {
  kind.value = (event.target as HTMLSelectElement).value as AssetKind
}

function selectFile(event: Event): void {
  selectedFile.value = (event.target as HTMLInputElement).files?.[0]
}

async function uploadSelectedFile(): Promise<void> {
  const file = selectedFile.value
  if (!file)
    return
  const completed = await driveUpload.upload(file)
  if (!completed)
    return
  assetId.value = completed.assetId
  sha256.value = completed.sha256
  label.value ||= file.name
  const contentType = studioUploadContentType(file)
  if (['application/x-subrip', 'text/vtt'].includes(contentType))
    kind.value = 'subtitle'
  else if (contentType.startsWith('audio/'))
    kind.value = 'audio'
  else if (contentType.startsWith('video/'))
    kind.value = 'video'
  else if (contentType.startsWith('image/') && kind.value !== 'cover')
    kind.value = 'image'
}

async function submit(): Promise<void> {
  const campaign = props.campaigns.find(candidate => candidate.id === campaignId.value)
  if (!campaign)
    return

  const result = await run(() => $fetch(`/api/campaigns/${campaign.id}/assets`, {
    body: {
      asset: {
        assetId: assetId.value,
        kind: kind.value,
        label: label.value,
        provider: 'drive',
        sha256: sha256.value,
      },
      expectedRevision: campaign.revision,
    },
    method: 'POST',
  }))
  if (!result)
    return

  assetId.value = ''
  label.value = ''
  sha256.value = ''
  emit('attached')
}
</script>

<template>
  <form class="asset-reference-form" @submit.prevent="submit">
    <header>
      <span class="asset-form-icon"><Link2 :size="18" /></span>
      <div>
        <span class="utility-label">Attach immutable reference</span>
        <h2>关联 Drive 素材</h2>
      </div>
    </header>

    <label>
      <span>内容项目</span>
      <select v-model="campaignId" :disabled="driveUpload.pending.value" class="ui-select focus-ring" required>
        <option v-for="campaign in props.campaigns" :key="campaign.id" :value="campaign.id">
          {{ campaign.title }} · REV {{ campaign.revision }}
        </option>
      </select>
    </label>

    <div class="asset-form-grid">
      <label>
        <span>素材类型</span>
        <select class="ui-select focus-ring" :value="kind" @change="selectKind">
          <option value="video">视频</option>
          <option value="audio">音频</option>
          <option value="cover">封面</option>
          <option value="image">图片</option>
          <option value="subtitle">字幕</option>
        </select>
      </label>
      <label>
        <span>显示名称</span>
        <Input v-model="label" required maxlength="120" placeholder="例如：45 秒演示成片" />
      </label>
    </div>

    <section class="asset-direct-upload" aria-labelledby="asset-direct-upload-title">
      <div>
        <span class="utility-label">Private COS direct upload</span>
        <strong id="asset-direct-upload-title">先上传到 Drive，再自动回填引用</strong>
        <small>文件直传 COS，后台完成验收。刷新后重选原文件可续传；已传完的任务会继续追踪验收。</small>
      </div>
      <p v-if="driveUpload.recoveryName.value && driveUpload.stage.value !== 'ready'" class="asset-upload-recovery">
        恢复任务：{{ driveUpload.recoveryName.value }}
        <Button v-if="driveUpload.stage.value === 'verifying'" type="button" variant="outline" :disabled="driveUpload.pending.value" @click="driveUpload.resumeVerification()">
          继续验收
        </Button>
        <Button type="button" variant="outline" :disabled="driveUpload.pending.value" @click="driveUpload.forget()">
          清除本地恢复记录
        </Button>
      </p>
      <input aria-label="选择要上传到 Drive 的素材文件" type="file" accept="audio/*,image/*,video/*,.json,.srt,.vtt" :disabled="driveUpload.pending.value" @change="selectFile">
      <Button type="button" variant="outline" :disabled="!selectedFile || driveUpload.pending.value || Boolean(uploadCapacityError)" @click="uploadSelectedFile">
        {{ driveUpload.pending.value ? '处理中' : driveUpload.errorMessage.value ? '继续重试' : '上传并验收' }}
      </Button>
      <small v-if="selectedFile">{{ selectedFile.name }} · {{ (selectedFile.size / 1024 / 1024).toFixed(2) }} MiB</small>
      <p v-if="uploadCapacityError" class="form-error" role="alert">
        {{ uploadCapacityError }}
      </p>
      <p v-if="driveUpload.stage.value !== 'idle'" role="status" aria-live="polite">
        {{ { reserving: '正在申请上传授权', uploading: '正在上传文件', verifying: '上传完成，正在校验文件', ready: '校验通过，可以关联素材' }[driveUpload.stage.value] }}
      </p>
      <progress v-if="driveUpload.progress.value" aria-label="文件上传进度" :value="driveUpload.progress.value.percent" max="1" />
      <p v-if="driveUpload.errorMessage.value" class="form-error" role="alert">
        {{ driveUpload.errorMessage.value }}
      </p>
    </section>

    <label>
      <span>Drive asset ID</span>
      <Input v-model="assetId" required maxlength="160" placeholder="drive_asset_id" />
    </label>
    <label>
      <span>SHA-256</span>
      <Input v-model="sha256" required minlength="64" maxlength="64" pattern="[a-fA-F0-9]{64}" placeholder="64 位十六进制哈希" />
    </label>

    <p v-if="errorMessage" class="form-error" role="alert">
      {{ errorMessage }}
    </p>
    <Button type="submit" :disabled="pending || driveUpload.pending.value || !campaignId">
      <Plus :size="16" />{{ pending ? '正在同步' : '关联素材引用' }}
    </Button>
  </form>
</template>
