<script setup lang="ts">
import type { Campaign, PlatformId } from '@yunyoujun/studio-core'
import type { PublicationAdapterSnapshot } from '../../../shared/publication-adapters'
import { Archive } from '@lucide/vue'
import { getCampaignSourceRevision, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { computed, shallowRef, useRoute, useRouter, useRuntimeConfig, watch } from '#imports'
import { Button } from '../ui/button'
import CampaignArchiveDialog from './CampaignArchiveDialog.vue'
import PublicationApprovalCard from './PublicationApprovalCard.vue'
import PublicationDispatchDialog from './PublicationDispatchDialog.vue'
import PublicationEditGuide from './PublicationEditGuide.vue'
import PublicationPackDialog from './PublicationPackDialog.vue'
import PublicationPreviewDialog from './PublicationPreviewDialog.vue'
import PublicationQueueDialog from './PublicationQueueDialog.vue'
import PublicationReconcileDialog from './PublicationReconcileDialog.vue'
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
const router = useRouter()
const config = useRuntimeConfig()
const requestedCampaignId = typeof route.query.campaign === 'string' ? route.query.campaign : ''
const selectedCampaignId = shallowRef(props.campaigns.some(campaign => campaign.id === requestedCampaignId)
  ? requestedCampaignId
  : props.campaigns[0]?.id ?? '')
const selectedPlatforms = shallowRef<PlatformId[]>([])
const reconcileDialogOpen = shallowRef(false)
const packDialogOpen = shallowRef(false)
const dispatchDialogOpen = shallowRef(false)
const dispatchPlatform = shallowRef<PlatformId>('x')
const previewDialogOpen = shallowRef(false)
const queueDialogOpen = shallowRef(false)
const archiveDialogOpen = shallowRef(typeof route.query.archive === 'string')
const packPlatform = shallowRef<PlatformId>('bilibili')
const previewPlatform = shallowRef<PlatformId>('bilibili')

const selectedCampaign = computed(() => props.campaigns.find(campaign => campaign.id === selectedCampaignId.value) ?? props.campaigns[0])
const publicationQueueLabel = computed(() => selectedCampaign.value?.publicationQueue
  ?.map(wave => wave.platforms.map(platform => PLATFORM_LABELS[platform]).join(' / '))
  .join(' → '))
const pendingReviewCount = computed(() => selectedCampaign.value?.publications
  .filter(publication => (publication.status === 'ready' || (publication.status === 'published' && publication.reconciliation && !publication.reconciliation.archiveId)) && publication.pack?.sourceRevision === getCampaignSourceRevision(selectedCampaign.value!))
  .length ?? 0)
const previewPublication = computed(() => selectedCampaign.value?.publications
  .find(publication => publication.platform === previewPlatform.value && publication.pack))
const dispatchPublication = computed(() => selectedCampaign.value?.publications
  .find(publication => publication.platform === dispatchPlatform.value && publication.pack))

watch(() => props.campaigns, (campaigns) => {
  if (!campaigns.some(campaign => campaign.id === selectedCampaignId.value))
    selectedCampaignId.value = campaigns[0]?.id ?? ''
}, { deep: false })

watch(() => route.query.campaign, (campaignId) => {
  if (typeof campaignId === 'string' && props.campaigns.some(campaign => campaign.id === campaignId))
    selectedCampaignId.value = campaignId
})

watch(() => route.query.archive, (archiveId) => {
  if (typeof archiveId === 'string')
    archiveDialogOpen.value = true
})

watch(archiveDialogOpen, (isOpen) => {
  if (!isOpen && typeof route.query.archive === 'string') {
    const nextQuery = { ...route.query }
    delete nextQuery.archive
    void router.replace({ query: nextQuery })
  }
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

function openDispatch(platform: PlatformId): void {
  dispatchPlatform.value = platform
  dispatchDialogOpen.value = true
}

function editDispatchPack(): void {
  dispatchDialogOpen.value = false
  openPack(dispatchPlatform.value)
}

function handleArchived(): void {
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

    <PublicationEditGuide />

    <div class="approval-action-bar">
      <div>
        <Archive :size="20" />
        <p><strong>{{ pendingReviewCount }} 个平台待归档 · 已选 {{ selectedPlatforms.length }} 个</strong><span>仅归档与当前来源版本一致的发布包；旧版草稿需先更新。</span></p>
      </div>
      <Button @click="archiveDialogOpen = true">
        <Archive :size="16" />{{ pendingReviewCount ? '最终预览并归档' : '查看归档历史' }}
      </Button>
    </div>

    <div class="publication-approval-grid">
      <PublicationApprovalCard
        v-for="publication in selectedCampaign.publications"
        :key="publication.platform"
        :adapter="publication.platform === 'x' ? props.adapters.x : publication.platform === 'bilibili' ? props.adapters.bilibili : undefined"
        :campaign="selectedCampaign"
        :cover-editor-origin="String(config.public.coverEditorOrigin)"
        :publication="publication"
        :selected="selectedPlatforms.includes(publication.platform)"
        @reconcile="reconcileDialogOpen = true"
        @dispatch="openDispatch(publication.platform)"
        @prepare="openPack(publication.platform)"
        @preview="openPreview(publication.platform)"
        @select="selected => selectPlatform(publication.platform, selected)"
      />
    </div>

    <PublicationReconcileDialog v-model:open="reconcileDialogOpen" :campaign="selectedCampaign" @saved="emit('changed')" />
    <PublicationPackDialog
      v-model:open="packDialogOpen"
      :campaign="selectedCampaign"
      :platform="packPlatform"
      @saved="emit('changed')"
    />
    <PublicationDispatchDialog
      v-if="dispatchPublication"
      v-model:open="dispatchDialogOpen"
      :adapter="dispatchPlatform === 'bilibili' ? props.adapters.bilibili! : props.adapters.x"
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
    <CampaignArchiveDialog
      v-model:open="archiveDialogOpen"
      :campaign="selectedCampaign"
      :initial-platforms="selectedPlatforms"
      :requested-archive-id="typeof route.query.archive === 'string' ? route.query.archive : undefined"
      @archived="handleArchived"
    />
  </section>
  <section v-else class="control-empty">
    <h2>先创建一个内容项目。</h2>
    <p>发布包必须属于一个 Campaign，才能绑定事实版本和人工批准。</p>
  </section>
</template>
