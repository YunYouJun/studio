<script setup lang="ts">
import type { AssetKind, Campaign } from '@yunyoujun/studio-core'
import { Link2, Plus } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { shallowRef, watch } from '#imports'
import { useDriveUpload } from '../../composables/useDriveUpload'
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
const driveUpload = useDriveUpload()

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
  if (file.type.startsWith('audio/'))
    kind.value = 'audio'
  else if (file.type.startsWith('video/'))
    kind.value = 'video'
  else if (file.type.startsWith('image/') && kind.value !== 'cover')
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
      <select v-model="campaignId" class="ui-select focus-ring" required>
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
        <small>文件字节直达私有 COS；Studio 服务端只转发 reserve / complete 元数据。</small>
      </div>
      <input aria-label="选择要上传到 Drive 的素材文件" type="file" accept="audio/*,image/*,video/*,.json,.srt,.vtt" @change="selectFile">
      <Button type="button" variant="outline" :disabled="!selectedFile || driveUpload.pending.value" @click="uploadSelectedFile">
        {{ driveUpload.pending.value ? '正在直传' : '上传并验收' }}
      </Button>
      <progress v-if="driveUpload.progress.value" :value="driveUpload.progress.value.percent" max="1" />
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
