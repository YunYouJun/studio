<script setup lang="ts">
import type { Campaign, PlatformId } from '@yunyoujun/studio-core'
import type { PublicationAdapterSnapshot } from '../../../shared/publication-adapters'
import { ShieldCheck } from '@lucide/vue'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, useRoute, useRuntimeConfig, watch } from '#imports'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import PublicationApprovalCard from './PublicationApprovalCard.vue'
import PublicationDispatchDialog from './PublicationDispatchDialog.vue'
import PublicationPackDialog from './PublicationPackDialog.vue'
import PublicationPreviewDialog from './PublicationPreviewDialog.vue'
import PublicationQueueDialog from './PublicationQueueDialog.vue'
import PublicationWorkspaceHeader from './PublicationWorkspaceHeader.vue'

interface Props {
  adapters: PublicationAdapterSnapshot
  campaigns: Campaign[]
}

interface Emits {
  changed: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const route = useRoute()
const config = useRuntimeConfig()
const requestedCampaignId = typeof route.query.campaign === 'string' ? route.query.campaign : ''
const selectedCampaignId = shallowRef(props.campaigns.some(campaign => campaign.id === requestedCampaignId)
  ? requestedCampaignId
  : props.campaigns[0]?.id ?? '')
const selectedPlatforms = shallowRef<PlatformId[]>([])
const packDialogOpen = shallowRef(false)
const dispatchDialogOpen = shallowRef(false)
const previewDialogOpen = shallowRef(false)
const queueDialogOpen = shallowRef(false)
const packPlatform = shallowRef<PlatformId>('bilibili')
const previewPlatform = shallowRef<PlatformId>('bilibili')
const { errorMessage, pending, run } = useWorkbenchMutation()

const selectedCampaign = computed(() => props.campaigns.find(campaign => campaign.id === selectedCampaignId.value) ?? props.campaigns[0])
const publicationQueueLabel = computed(() => selectedCampaign.value?.publicationQueue
  ?.map(wave => wave.platforms.map(platform => PLATFORM_LABELS[platform]).join(' / '))
  .join(' → '))
const pendingReviewCount = computed(() => selectedCampaign.value?.publications
  .filter(publication => publication.status === 'ready')
  .length ?? 0)
const previewPublication = computed(() => selectedCampaign.value?.publications
  .find(publication => publication.platform === previewPlatform.value && publication.pack))
const dispatchPublication = computed(() => selectedCampaign.value?.publications
  .find(publication => publication.platform === 'x' && publication.pack))

watch(() => props.campaigns, (campaigns) => {
  if (!campaigns.some(campaign => campaign.id === selectedCampaignId.value))
    selectedCampaignId.value = campaigns[0]?.id ?? ''
}, { deep: false })

watch(() => route.query.campaign, (campaignId) => {
  if (typeof campaignId === 'string' && props.campaigns.some(campaign => campaign.id === campaignId))
    selectedCampaignId.value = campaignId
})

watch(() => selectedCampaign.value?.revision, () => {
  selectedPlatforms.value = []
})

function selectCampaign(campaignId: string): void {
  selectedCampaignId.value = campaignId
}

function selectPlatform(platform: PlatformId, selected: boolean): void {
  if (selected && !selectedPlatforms.value.includes(platform))
    selectedPlatforms.value = [...selectedPlatforms.value, platform]
  if (!selected)
    selectedPlatforms.value = selectedPlatforms.value.filter(candidate => candidate !== platform)
}

function openPack(platform: PlatformId): void {
  packPlatform.value = platform
  packDialogOpen.value = true
}

function openPreview(platform: PlatformId): void {
  previewPlatform.value = platform
  previewDialogOpen.value = true
}

function openDispatch(): void {
  dispatchDialogOpen.value = true
}

function editDispatchPack(): void {
  dispatchDialogOpen.value = false
  openPack('x')
}

async function approveSelected(): Promise<void> {
  const campaign = selectedCampaign.value
  if (!campaign || !selectedPlatforms.value.length)
    return

  const result = await run(() => $fetch(`/api/campaigns/${campaign.id}/approvals`, {
    body: {
      expectedRevision: campaign.revision,
      platforms: selectedPlatforms.value,
    },
    method: 'POST',
  }))
  if (!result)
    return

  selectedPlatforms.value = []
  emit('changed')
}
</script>

<template>
  <section v-if="selectedCampaign" class="publication-workspace">
    <PublicationWorkspaceHeader
      :campaign="selectedCampaign"
      :campaigns="props.campaigns"
      :pending-review-count="pendingReviewCount"
      :publication-queue-label="publicationQueueLabel"
      @change-campaign="selectCampaign"
      @edit-queue="queueDialogOpen = true"
    />

    <div class="approval-action-bar">
      <div>
        <ShieldCheck :size="20" />
        <p><strong>{{ selectedPlatforms.length }} 个平台待批准</strong><span>选择已解锁的平台包；内容、素材或 Campaign revision 变化后批准立即失效。</span></p>
      </div>
      <Button :disabled="pending || selectedPlatforms.length === 0" @click="approveSelected">
        <ShieldCheck :size="16" />{{ pending ? '正在记录批准' : '人工批准所选发布包' }}
      </Button>
    </div>

    <div class="publication-approval-grid">
      <PublicationApprovalCard
        v-for="publication in selectedCampaign.publications"
        :key="publication.platform"
        :adapter="publication.platform === 'x' ? props.adapters.x : undefined"
        :campaign="selectedCampaign"
        :cover-editor-origin="String(config.public.coverEditorOrigin)"
        :publication="publication"
        :selected="selectedPlatforms.includes(publication.platform)"
        @dispatch="openDispatch"
        @prepare="openPack(publication.platform)"
        @preview="openPreview(publication.platform)"
        @select="selected => selectPlatform(publication.platform, selected)"
      />
    </div>

    <p v-if="errorMessage" class="form-error" role="alert">
      {{ errorMessage }}
    </p>

    <PublicationPackDialog
      v-model:open="packDialogOpen"
      :campaign="selectedCampaign"
      :platform="packPlatform"
      @saved="emit('changed')"
    />
    <PublicationDispatchDialog
      v-if="dispatchPublication"
      v-model:open="dispatchDialogOpen"
      :adapter="props.adapters.x"
      :campaign="selectedCampaign"
      :publication="dispatchPublication"
      @edit="editDispatchPack"
      @saved="emit('changed')"
    />
    <PublicationPreviewDialog
      v-if="previewPublication"
      v-model:open="previewDialogOpen"
      :campaign="selectedCampaign"
      :publication="previewPublication"
    />
    <PublicationQueueDialog
      v-model:open="queueDialogOpen"
      :campaign="selectedCampaign"
      @saved="emit('changed')"
    />
  </section>
  <section v-else class="control-empty">
    <h2>先创建一个内容项目。</h2>
    <p>发布包必须属于一个 Campaign，才能绑定事实版本和人工批准。</p>
  </section>
</template>
