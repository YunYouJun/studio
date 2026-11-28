<script setup lang="ts">
import type { AssetKind, Campaign } from '@yunyoujun/studio-core'
import { Link2, Plus } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, shallowRef, useTemplateRef, watch } from '#imports'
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
const inputMode = shallowRef<'manual' | 'upload'>('upload')
const manualAssetId = shallowRef('')
const manualSha256 = shallowRef('')
const kind = shallowRef<AssetKind>('video')
const label = shallowRef('')
const selectedFile = shallowRef<File>()
const autoFilledLabel = shallowRef('')
const uploadedReference = shallowRef<{ assetId: string, sha256: string }>()
const uploadedForCampaignId = shallowRef('')
const uploadedForFileKey = shallowRef('')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const manualOpen = shallowRef(false)
const validationError = shallowRef('')
const { errorMessage, pending, run } = useWorkbenchMutation()
const driveUpload = useDriveUpload(() => `asset:${campaignId.value}`)
const busy = computed(() => pending.value || driveUpload.pending.value)
const uploadCapacityError = computed(() => selectedFile.value && selectedFile.value.size > STUDIO_DRIVE_MAX_UPLOAD_BYTES
  ? '文件超出 COS 单对象上限。'
  : '')

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`
}

watch(campaignId, () => {
  uploadedReference.value = undefined
  uploadedForCampaignId.value = ''
  uploadedForFileKey.value = ''
  selectedFile.value = undefined
  validationError.value = ''
  if (fileInput.value)
    fileInput.value.value = ''
})

function inferAssetKind(file: Pick<File, 'name' | 'type'>): void {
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

watch(driveUpload.restored, (result) => {
  if (result && driveUpload.restoredScope.value === `asset:${campaignId.value}`) {
    uploadedReference.value = { assetId: result.assetId, sha256: result.sha256 }
    uploadedForCampaignId.value = campaignId.value
    label.value ||= driveUpload.recoveryName.value
    if (driveUpload.recoveryName.value)
      inferAssetKind({ name: driveUpload.recoveryName.value, type: '' })
    uploadedForFileKey.value = ''
    selectedFile.value = undefined
    if (inputMode.value !== 'manual')
      inputMode.value = 'upload'
    if (fileInput.value)
      fileInput.value.value = ''
  }
  else if (!selectedFile.value) {
    uploadedReference.value = undefined
    uploadedForCampaignId.value = ''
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
  validationError.value = ''
  const nextFile = (event.target as HTMLInputElement).files?.[0]
  // Clear prior verified upload result so stale bytes are never submitted for a new file,
  // while keeping matching resumable checkpoints intact so reselecting the same file resumes cleanly.
  uploadedReference.value = undefined
  uploadedForCampaignId.value = ''
  uploadedForFileKey.value = ''
  if (!driveUpload.pending.value && nextFile && driveUpload.recoveryName.value && nextFile.name !== driveUpload.recoveryName.value)
    driveUpload.forget()
  selectedFile.value = nextFile
  if (nextFile) {
    inputMode.value = 'upload'
    if (!label.value.trim() || label.value === autoFilledLabel.value) {
      label.value = nextFile.name
      autoFilledLabel.value = nextFile.name
    }
    inferAssetKind(nextFile)
  }
}

function handleManualReferenceInput(): void {
  validationError.value = ''
  inputMode.value = 'manual'
  // Switching to manual inputs disassociates any selected file or recovered upload so upload/manual states never mix.
  uploadedReference.value = undefined
  uploadedForCampaignId.value = ''
  uploadedForFileKey.value = ''
  if (selectedFile.value) {
    selectedFile.value = undefined
    if (fileInput.value)
      fileInput.value.value = ''
  }
}

async function uploadSelectedFile(): Promise<boolean> {
  const file = selectedFile.value
  const targetCampaignId = campaignId.value
  if (!file || !targetCampaignId)
    return false
  const completed = await driveUpload.upload(file)
  if (!completed || campaignId.value !== targetCampaignId)
    return false
  uploadedReference.value = { assetId: completed.assetId, sha256: completed.sha256 }
  uploadedForCampaignId.value = targetCampaignId
  uploadedForFileKey.value = fileKey(file)
  label.value ||= file.name
  return true
}

async function submit(): Promise<void> {
  validationError.value = ''
  const campaign = props.campaigns.find(candidate => candidate.id === campaignId.value)
  if (!campaign) {
    validationError.value = '请先选择目标内容项目。'
    return
  }
  if (uploadCapacityError.value) {
    validationError.value = uploadCapacityError.value
    return
  }

  let resolvedReference: { assetId: string, sha256: string } | undefined
  if (inputMode.value === 'manual') {
    resolvedReference = {
      assetId: manualAssetId.value.trim(),
      sha256: manualSha256.value.trim(),
    }
  }
  else if (selectedFile.value) {
    if (
      uploadedForFileKey.value !== fileKey(selectedFile.value)
      || uploadedForCampaignId.value !== campaign.id
      || !uploadedReference.value
    ) {
      const uploaded = await uploadSelectedFile()
      if (!uploaded)
        return
    }
    resolvedReference = uploadedReference.value
  }
  else if (uploadedReference.value && uploadedForCampaignId.value === campaign.id) {
    resolvedReference = uploadedReference.value
  }

  if (!label.value.trim()) {
    validationError.value = '请填写素材显示名称。'
    return
  }
  if (!resolvedReference?.assetId || !/^[a-f0-9]{64}$/iu.test(resolvedReference.sha256)) {
    manualOpen.value = true
    validationError.value = '请先选择文件上传并验收，或手动填写完整的 Drive asset ID 与 64 位 SHA-256。'
    return
  }

  const result = await run(() => $fetch(`/api/campaigns/${campaign.id}/assets`, {
    body: {
      asset: {
        assetId: resolvedReference.assetId,
        kind: kind.value,
        label: label.value.trim(),
        provider: 'drive',
        sha256: resolvedReference.sha256,
      },
      expectedRevision: campaign.revision,
    },
    method: 'POST',
  }))
  if (!result)
    return

  inputMode.value = 'upload'
  manualAssetId.value = ''
  manualSha256.value = ''
  label.value = ''
  autoFilledLabel.value = ''
  uploadedReference.value = undefined
  uploadedForCampaignId.value = ''
  uploadedForFileKey.value = ''
  selectedFile.value = undefined
  if (fileInput.value)
    fileInput.value.value = ''
  driveUpload.forget()
  emit('attached')
}
</script>

<template>
  <form class="asset-reference-form" novalidate @submit.prevent="submit">
    <header>
      <span class="asset-form-icon"><Link2 :size="18" /></span>
      <div>
        <span class="utility-label">不可变引用</span>
        <h2>上传并关联 Drive 素材</h2>
      </div>
    </header>

    <label>
      <span>内容项目</span>
      <select v-model="campaignId" :disabled="busy" class="ui-select focus-ring" required>
        <option v-for="campaign in props.campaigns" :key="campaign.id" :value="campaign.id">
          {{ campaign.title }} · REV {{ campaign.revision }}
        </option>
      </select>
    </label>

    <div class="asset-form-grid">
      <label>
        <span>素材类型</span>
        <select class="ui-select focus-ring" :disabled="busy" :value="kind" @change="selectKind">
          <option value="video">视频</option>
          <option value="audio">音频</option>
          <option value="cover">封面</option>
          <option value="image">图片</option>
          <option value="subtitle">字幕</option>
        </select>
      </label>
      <label>
        <span>显示名称</span>
        <Input v-model="label" :disabled="busy" required maxlength="120" placeholder="例如：45 秒演示成片" />
      </label>
    </div>

    <section class="asset-direct-upload" aria-labelledby="asset-direct-upload-title">
      <div>
        <span class="utility-label">私有 COS 直传</span>
        <strong id="asset-direct-upload-title">选择文件后，点击下方“上传并关联”自动完成验收与绑定</strong>
        <small>文件直传 COS，后台完成验收。刷新后重选原文件可续传；已传完的任务会继续追踪验收。</small>
      </div>
      <p v-if="driveUpload.recoveryName.value && driveUpload.stage.value !== 'ready'" class="asset-upload-recovery">
        恢复任务：{{ driveUpload.recoveryName.value }}
        <Button v-if="driveUpload.stage.value === 'verifying'" type="button" variant="outline" :disabled="busy" @click="driveUpload.resumeVerification()">
          继续验收
        </Button>
        <Button type="button" variant="outline" :disabled="busy" @click="driveUpload.forget()">
          清除本地恢复记录
        </Button>
      </p>
      <input ref="fileInput" aria-label="选择要上传到 Drive 的素材文件" type="file" accept="audio/*,image/*,video/*,.json,.srt,.vtt" :disabled="busy" @change="selectFile">
      <small v-if="selectedFile">{{ selectedFile.name }} · {{ (selectedFile.size / 1024 / 1024).toFixed(2) }} MiB</small>
      <p v-if="uploadCapacityError" class="form-error" role="alert">
        {{ uploadCapacityError }}
      </p>
      <p v-if="driveUpload.stage.value !== 'idle'" role="status" aria-live="polite">
        {{ { reserving: '正在申请上传授权', uploading: '正在上传文件', verifying: '上传完成，正在校验文件', ready: '校验通过，正在等待关联或可直接提交' }[driveUpload.stage.value] }}
      </p>
      <progress v-if="driveUpload.progress.value" aria-label="文件上传进度" :value="driveUpload.progress.value.percent" max="1" />
      <p v-if="driveUpload.errorMessage.value" class="form-error" role="alert">
        {{ driveUpload.errorMessage.value }}
      </p>
    </section>

    <details :open="manualOpen || (!selectedFile && !uploadedReference && Boolean(manualAssetId || manualSha256))" class="asset-manual-details" @toggle="manualOpen = ($event.target as HTMLDetailsElement).open">
      <summary>手动填写已有引用（asset ID 与 SHA-256）</summary>
      <div class="asset-manual-fields">
        <label>
          <span>Drive asset ID</span>
          <Input v-model="manualAssetId" :disabled="busy" maxlength="160" placeholder="drive_asset_id" @input="handleManualReferenceInput" />
        </label>
        <label>
          <span>SHA-256</span>
          <Input v-model="manualSha256" :disabled="busy" minlength="64" maxlength="64" pattern="[a-fA-F0-9]{64}" placeholder="64 位十六进制哈希" @input="handleManualReferenceInput" />
        </label>
      </div>
    </details>

    <p v-if="validationError || errorMessage" class="form-error" role="alert">
      {{ validationError || errorMessage }}
    </p>
    <Button type="submit" :disabled="busy">
      <Plus :size="16" />{{ driveUpload.pending.value ? '正在上传并验收…' : pending ? '正在同步关联…' : selectedFile && uploadedForFileKey !== fileKey(selectedFile) ? '上传并关联素材' : '关联素材引用' }}
    </Button>
  </form>
</template>

<style scoped>
.asset-manual-details {
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 12px 14px;
  background: var(--surface-subtle);
}

.asset-manual-details summary {
  cursor: pointer;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  font-weight: 600;
}

.asset-manual-fields {
  display: grid;
  gap: 12px;
  margin-top: 12px;
}

.asset-manual-fields label {
  display: grid;
  gap: 6px;
}
</style>
