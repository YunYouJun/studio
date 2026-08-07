<script setup lang="ts">
import type { AssetKind, Campaign } from '@yunyoujun/studio-core'
import { Link2, Plus } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { shallowRef, watch } from '#imports'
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
const { errorMessage, pending, run } = useWorkbenchMutation()

watch(() => props.campaigns, (campaigns) => {
  if (!campaigns.some(campaign => campaign.id === campaignId.value))
    campaignId.value = campaigns[0]?.id ?? ''
}, { deep: false })

function selectKind(event: Event): void {
  kind.value = (event.target as HTMLSelectElement).value as AssetKind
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
          <option value="cover">封面</option>
          <option value="image">图片</option>
        </select>
      </label>
      <label>
        <span>显示名称</span>
        <Input v-model="label" required maxlength="120" placeholder="例如：45 秒演示成片" />
      </label>
    </div>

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
    <Button type="submit" :disabled="pending || !campaignId">
      <Plus :size="16" />{{ pending ? '正在同步' : '关联素材引用' }}
    </Button>
  </form>
</template>
