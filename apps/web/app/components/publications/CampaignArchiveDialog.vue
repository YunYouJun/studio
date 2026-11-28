<script setup lang="ts">
import type {
  Campaign,
  CampaignArchiveManifest,
  CampaignArchiveRecord,
  CampaignArchiveTextFile,
  CampaignArchiveTombstone,
  CampaignContentRef,
  CampaignShareHandoffDraft,
  CampaignWorkspaceRevision,
  PlatformId,
} from '@yunyoujun/studio-core'
import type { CampaignArchiveReview as ArchiveReview, ArchiveReviewItem } from '../../../shared/campaign-archive-review'
import { Archive, Check, RefreshCw, ShieldCheck, Trash2 } from '@lucide/vue'
import { getCampaignSourceRevision, getPublicationQueueBlockers, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { defineAsyncComponent } from 'vue'
import { computed, nextTick, ref, shallowRef, useRoute, useRouter, useRuntimeConfig, useTemplateRef, watch } from '#imports'
import { ARCHIVE_STATUS_LABELS } from '#shared/campaign-archive-review'
import { AUTOMATIC_PUBLICATION_PLATFORMS } from '#shared/publication-automation'
import { useDriveUpload } from '../../composables/useDriveUpload'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { getApiErrorMessage } from '../../utils/api-errors'
import { startBrowserDownload } from '../../utils/browser-download'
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
import ArchiveOriginals from './ArchiveOriginals.vue'
import CampaignArchiveHistory from './CampaignArchiveHistory.vue'
import CampaignArchiveReview from './CampaignArchiveReview.vue'

interface Props {
  campaign: Campaign
  initialPlatforms: PlatformId[]
  requestedArchiveId?: string
}

interface Emits {
  archived: []
}

interface ArchiveArtifactPreview {
  byteLength: number
  content: string
  mediaType: 'application/json'
  name: string
  sha256: string
}

interface ArchivePreview {
  artifact: ArchiveArtifactPreview
  campaignRevision: number
  createdAt: string
  contentRef: CampaignContentRef
  inputHash: string
  manifest: CampaignArchiveManifest
  manifestHash: string
  reused: false
  review: ArchiveReview
  supersedesArchiveId?: string
  textFiles: CampaignArchiveTextFile[]
}

interface ReusedArchivePreview {
  archive: CampaignArchiveRecord
  reused: true
}

interface GeneratedDownloadState {
  errorCode?: string
  id: string
  status: 'cleaned' | 'cleaning' | 'failed' | 'pending' | 'ready' | 'running'
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const route = useRoute()
const router = useRouter()
const open = defineModel<boolean>('open', { required: true })
const selectedPlatforms = ref<PlatformId[]>([])
const includeQqGroup = shallowRef(false)
const qqBody = shallowRef('')
const qqDestinationUrl = shallowRef('')
const rejectionReason = shallowRef('')
const rejecting = shallowRef(false)
const publishConfirmPending = shallowRef(false)
const rejectionTextarea = useTemplateRef<{ $el?: HTMLElement } | HTMLElement>('rejectionTextarea')
const captionEditing = shallowRef(false)
const captionArchive = shallowRef<CampaignArchiveRecord>()
const archiveReview = shallowRef<ArchiveReview>()
const reviewPending = shallowRef(false)
const reviewError = shallowRef('')
const reviewAttempt = shallowRef(0)
const preview = shallowRef<ArchivePreview>()
const completedArchive = shallowRef<CampaignArchiveRecord>()
const LocalCodexCampaignPanel = defineAsyncComponent(() => import('../codex/LocalCodexCampaignPanel.vue'))
const runtimeConfig = useRuntimeConfig()
const showPublicationTask = shallowRef(false)
const publicationTaskLoaded = shallowRef(false)

watch(showPublicationTask, (visible) => {
  if (visible)
    publicationTaskLoaded.value = true
})

watch(() => props.campaign.id, () => {
  showPublicationTask.value = false
  publicationTaskLoaded.value = false
})
const publicationStarting = shallowRef(false)
const publicationStartupError = shallowRef('')
function publicationDispatch(platform: PlatformId) {
  return props.campaign.publications.find(item => item.platform === platform)?.dispatch
}
function isPublicationReconciliation(platform: PlatformId): boolean {
  const dispatch = publicationDispatch(platform)
  return Boolean(dispatch && dispatch.archiveId === completedArchive.value?.archiveId && dispatch.state === 'unknown')
}
function publicationBlockReason(platform: PlatformId): string {
  if (isPublicationReconciliation(platform))
    return ''
  const blockers = getPublicationQueueBlockers(props.campaign, platform)
  return blockers.length ? `发布顺序要求先完成：${blockers.map(value => PLATFORM_LABELS[value]).join('、')}。本次尚未启动，也未提交到平台。` : ''
}
const publicationTaskVersion = shallowRef(0)
const automaticTargets = computed(() => completedArchive.value?.deliverables.filter(item => item.kind === 'platform' && item.platform && AUTOMATIC_PUBLICATION_PLATFORMS.some(platform => platform === item.platform) && ['approved', 'pending_approval'].includes(item.status)) ?? [])
const automaticTargetLabels = computed(() => automaticTargets.value.map(item => item.platform ? PLATFORM_LABELS[item.platform] : '').filter(Boolean).join('、'))
const publicationBlockingReason = computed(() => automaticTargets.value.map(item => item.platform && publicationBlockReason(item.platform)).filter(Boolean).join(' '))
const automaticPublicationEnabled = computed(() => runtimeConfig.public.studioLocalCodexEnabled === true)
const archives = ref<CampaignArchiveRecord[]>([])
const downloads = ref<Record<string, GeneratedDownloadState>>({})
const cleanups = ref<Record<string, GeneratedDownloadState>>({})
const tombstones = ref<CampaignArchiveTombstone[]>([])
const cleanupCandidate = shallowRef<CampaignArchiveRecord>()
const cleanupConfirmInput = shallowRef('')
const workspaceRevision = shallowRef<CampaignWorkspaceRevision>()
const workingCampaignRevision = shallowRef(props.campaign.revision)
const { errorMessage, pending, run } = useWorkbenchMutation()
const { errorMessage: driveErrorMessage, pending: drivePending, upload } = useDriveUpload(() => `archive:${props.campaign.id}:${preview.value?.artifact.sha256 ?? 'preview'}`)
const busy = computed(() => pending.value || drivePending.value)

const eligiblePlatforms = computed(() => props.campaign.publications
  .filter(publication => (publication.status === 'ready' || (publication.status === 'published' && publication.reconciliation && !publication.reconciliation.archiveId)) && publication.pack?.sourceRevision === getCampaignSourceRevision(props.campaign))
  .map(publication => publication.platform))
const selectionCount = computed(() => selectedPlatforms.value.length + (includeQqGroup.value ? 1 : 0))
const handoffs = computed(() => includeQqGroup.value
  ? [{
      assetIds: [],
      body: qqBody.value,
      destinationUrl: qqDestinationUrl.value,
      id: 'qq-group',
      title: 'QQ 群宣传',
    }]
  : [])

watch(cleanupCandidate, () => {
  cleanupConfirmInput.value = ''
})

watch(rejecting, async (isRejecting) => {
  if (isRejecting) {
    publishConfirmPending.value = false
    await nextTick()
    const el = rejectionTextarea.value instanceof HTMLElement
      ? rejectionTextarea.value
      : (rejectionTextarea.value?.$el as HTMLElement | undefined)
    el?.focus()
  }
})

watch([open, () => props.campaign.id], async ([value], _, onCleanup) => {
  if (!value) {
    publishConfirmPending.value = false
    cleanupCandidate.value = undefined
    cleanupConfirmInput.value = ''
    return
  }
  let active = true
  onCleanup(() => {
    active = false
  })
  selectedPlatforms.value = props.initialPlatforms.filter(platform => eligiblePlatforms.value.includes(platform))
  includeQqGroup.value = false
  qqBody.value = `${props.campaign.title}\n\n${props.campaign.summary}\n\n${props.campaign.projectUrl}`
  qqDestinationUrl.value = props.campaign.projectUrl
  preview.value = undefined
  captionArchive.value = undefined
  captionEditing.value = false
  publishConfirmPending.value = false
  workingCampaignRevision.value = props.campaign.revision
  completedArchive.value = undefined
  rejectionReason.value = ''
  cleanupCandidate.value = undefined
  cleanupConfirmInput.value = ''
  const result = await run(() => Promise.all([
    $fetch<{ archives: CampaignArchiveRecord[], tombstones: CampaignArchiveTombstone[] }>(`/api/campaigns/${props.campaign.id}/archives`),
    props.requestedArchiveId ? Promise.resolve(undefined) : $fetch<CampaignWorkspaceRevision>(`/api/campaigns/${props.campaign.id}/workspace`),
  ]))
  if (!active)
    return
  archives.value = result?.[0].archives ?? []
  tombstones.value = result?.[0].tombstones ?? []
  workspaceRevision.value = result?.[1]
  const qqHandoff = workspaceRevision.value?.workspace.handoffs.find(handoff => handoff.id === 'qq-group')
  if (qqHandoff) {
    includeQqGroup.value = true
    qqBody.value = qqHandoff.body
    qqDestinationUrl.value = qqHandoff.destinationUrl
  }
  if (props.requestedArchiveId)
    completedArchive.value = archives.value.find(archive => archive.archiveId === props.requestedArchiveId)
}, { immediate: true })

watch([open, () => completedArchive.value?.archiveId, reviewAttempt], async ([visible, archiveId], _, onCleanup) => {
  archiveReview.value = undefined
  reviewError.value = ''
  rejecting.value = false
  publishConfirmPending.value = false
  rejectionReason.value = ''
  reviewPending.value = false
  if (!visible || !archiveId)
    return
  if (route.query.archive !== archiveId)
    void router.replace({ query: { ...route.query, campaign: props.campaign.id, archive: archiveId } })
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  reviewPending.value = true
  try {
    const result = await $fetch<ArchiveReview>(`/api/campaigns/${props.campaign.id}/archives/${archiveId}/preview`, { signal: controller.signal })
    if (!controller.signal.aborted)
      archiveReview.value = result
  }
  catch (cause) {
    if (!controller.signal.aborted)
      reviewError.value = getApiErrorMessage(cause)
  }
  finally {
    if (!controller.signal.aborted)
      reviewPending.value = false
  }
})

watch(() => props.requestedArchiveId, (archiveId) => {
  const archive = archives.value.find(archive => archive.archiveId === archiveId)
  if (open.value && archive)
    completedArchive.value = archive
})

function handleOpenUpdate(nextOpen: boolean): void {
  if (!nextOpen && busy.value)
    return
  open.value = nextOpen
}

function blockInteractOutsideWhileBusy(event: Event): void {
  if (busy.value)
    event.preventDefault()
}

function setPlatform(platform: PlatformId, selected: boolean): void {
  selectedPlatforms.value = selected
    ? [...new Set([...selectedPlatforms.value, platform])]
    : selectedPlatforms.value.filter(candidate => candidate !== platform)
  preview.value = undefined
}

function selectAllPlatforms(): void {
  selectedPlatforms.value = [...eligiblePlatforms.value]
  preview.value = undefined
}

function resetPreview(): void {
  preview.value = undefined
}

async function createPreview(): Promise<void> {
  const saved = captionArchive.value
    ? await run(async () => ({
        campaign: { revision: workingCampaignRevision.value },
        contentRef: (await $fetch<CampaignWorkspaceRevision>(`/api/campaigns/${props.campaign.id}/workspace`)).contentRef,
        handoffs: [],
      }))
    : await run(() => $fetch<{ campaign: Campaign, contentRef: CampaignContentRef, handoffs: CampaignShareHandoffDraft[] }>(`/api/campaigns/${props.campaign.id}/handoffs`, {
        body: {
          expectedRevision: workingCampaignRevision.value,
          handoffs: handoffs.value,
        },
        method: 'PUT',
      }))
  if (!saved)
    return
  workingCampaignRevision.value = saved.campaign.revision
  const result = await run(() => $fetch<ArchivePreview | ReusedArchivePreview>(`/api/campaigns/${props.campaign.id}/archives/preview`, {
    body: {
      expectedCommitSha: saved.contentRef.commitSha,
      expectedRevision: saved.campaign.revision,
      handoffIds: saved.handoffs.map(handoff => handoff.id),
      platforms: selectedPlatforms.value,
    },
    method: 'POST',
  }))
  if (!result)
    return
  if (result.reused) {
    captionArchive.value = undefined
    completedArchive.value = result.archive
    emit('archived')
    return
  }
  preview.value = result
}

async function saveCaption(item: ArchiveReviewItem, body: string): Promise<void> {
  const archive = completedArchive.value ?? captionArchive.value
  if (!archive || !item.platform || !body.trim() || busy.value)
    return
  const result = await run(() => $fetch<{ campaign: Campaign }>(`/api/campaigns/${props.campaign.id}/archives/${archive.archiveId}/caption`, {
    method: 'PATCH',
    body: { platform: item.platform, expectedContentHash: item.contentHash, body },
  }))
  if (!result)
    return
  captionArchive.value = archive
  captionEditing.value = false
  workingCampaignRevision.value = result.campaign.revision
  selectedPlatforms.value = [item.platform]
  includeQqGroup.value = false
  preview.value = undefined
  completedArchive.value = undefined
  const nextQuery = { ...route.query }
  delete nextQuery.archive
  void router.replace({ query: nextQuery })
  emit('archived')
  await createPreview()
}

async function archiveAndRequestApproval(): Promise<void> {
  const value = preview.value
  if (!value)
    return
  // Generated content has no filesystem timestamp; keep its identity stable across retries.
  const file = new File([value.artifact.content], value.artifact.name, { type: value.artifact.mediaType, lastModified: 0 })
  const uploaded = await upload(file, value.artifact.sha256)
  if (!uploaded)
    return

  const result = await run(() => $fetch<{ archive: CampaignArchiveRecord, reused: boolean }>(`/api/campaigns/${props.campaign.id}/archives`, {
    body: {
      archiveId: value.manifest.archiveId,
      archiveVersion: value.manifest.archiveVersion,
      bundleAssetId: uploaded.assetId,
      bundleSha256: uploaded.sha256,
      createdAt: value.createdAt,
      expectedCommitSha: value.contentRef.commitSha,
      expectedRevision: value.campaignRevision,
      handoffIds: handoffs.value.map(handoff => handoff.id),
      platforms: selectedPlatforms.value,
      ...(value.supersedesArchiveId ? { supersedesArchiveId: value.supersedesArchiveId } : {}),
    },
    method: 'POST',
  }))
  if (!result)
    return
  completedArchive.value = result.archive
  captionArchive.value = undefined
  archives.value = [result.archive, ...archives.value.filter(archive => archive.archiveId !== result.archive.archiveId)]
  emit('archived')
}

async function publishArchive(platform: PlatformId): Promise<void> {
  const archive = completedArchive.value
  if (!archive || pending.value)
    return
  showPublicationTask.value = true
  publicationStartupError.value = ''
  if (publicationBlockReason(platform))
    return
  publicationStarting.value = true
  const result = await run(() => $fetch(`/api/local-codex/campaigns/${props.campaign.id}/archives/${archive.archiveId}/publish`, { method: 'POST', body: { platform } }))
  publicationStarting.value = false
  if (!result)
    publicationStartupError.value = errorMessage.value || '发布任务未能启动，请检查执行器状态。'
  publicationTaskVersion.value++
  if (result)
    emit('archived')
}

async function refreshPublicationState(): Promise<void> {
  const result = await run(() => $fetch<{ archives: CampaignArchiveRecord[] }>(`/api/campaigns/${props.campaign.id}/archives`))
  if (result) {
    archives.value = result.archives
    completedArchive.value = result.archives.find(item => item.archiveId === completedArchive.value?.archiveId)
    emit('archived')
  }
}

async function decideArchive(decision: 'approve' | 'reject', publish = false): Promise<void> {
  const archive = completedArchive.value
  if (!archive || archive.status !== 'pending_approval' || captionEditing.value || (decision === 'approve' && !archiveReview.value) || (decision === 'reject' && !rejectionReason.value.trim()))
    return
  publishConfirmPending.value = false
  const result = await run(() => $fetch<{ archive: CampaignArchiveRecord }>(`/api/campaigns/${props.campaign.id}/archives/${archive.archiveId}/decision`, {
    body: decision === 'approve'
      ? { decision }
      : { decision, reason: rejectionReason.value },
    method: 'POST',
  }))
  if (!result)
    return
  completedArchive.value = result.archive
  archives.value = archives.value.map(archive => archive.archiveId === result.archive.archiveId ? result.archive : archive)
  emit('archived')
  const target = automaticTargets.value[0]?.platform
  if (publish && target)
    await publishArchive(target)
}

async function downloadArchive(archive: CampaignArchiveRecord): Promise<void> {
  const current = downloads.value[archive.archiveId]
  if (current?.errorCode === 'QUOTA_EXCEEDED' || current?.status === 'pending' || current?.status === 'running')
    return
  const response = current?.status === 'failed'
    ? await run(() => $fetch<{ artifact: GeneratedDownloadState }>(`/api/campaigns/${props.campaign.id}/archives/${archive.archiveId}/download/retry`, {
        body: { artifactId: current.id },
        method: 'POST',
      }))
    : await run(() => $fetch<{ artifact: GeneratedDownloadState }>(`/api/campaigns/${props.campaign.id}/archives/${archive.archiveId}/download`, {
        method: 'POST',
      }))
  if (!response)
    return
  downloads.value = { ...downloads.value, [archive.archiveId]: response.artifact }
  await pollGeneratedDownload(archive.archiveId, response.artifact.id)
}

async function pollGeneratedDownload(archiveId: string, artifactId: string): Promise<void> {
  while (open.value) {
    const response = await run(() => $fetch<{
      artifact: GeneratedDownloadState
      download?: { url: string }
    }>(`/api/campaigns/${props.campaign.id}/archives/${archiveId}/download`, {
      query: { artifactId },
    }))
    if (!response)
      return
    downloads.value = { ...downloads.value, [archiveId]: response.artifact }
    if (response.download?.url) {
      startBrowserDownload(response.download.url)
      return
    }
    if (response.artifact.status === 'failed')
      return
    await new Promise(resolve => setTimeout(resolve, 5_000))
  }
}

function cleanupArchive(archive: CampaignArchiveRecord): void {
  cleanupCandidate.value = archive
  cleanupConfirmInput.value = ''
}

async function confirmCleanupArchive(): Promise<void> {
  const archive = cleanupCandidate.value
  if (!archive || cleanupConfirmInput.value.trim() !== archive.archiveVersion)
    return
  cleanupCandidate.value = undefined
  cleanupConfirmInput.value = ''
  const response = await run(() => $fetch<{ artifact: GeneratedDownloadState }>(`/api/campaigns/${props.campaign.id}/archives/${archive.archiveId}/cleanup`, { method: 'POST' }))
  if (!response)
    return
  cleanups.value = { ...cleanups.value, [archive.archiveId]: { ...response.artifact, status: 'cleaning' } }
  while (open.value) {
    const result = await run(() => $fetch<{ artifact: GeneratedDownloadState, tombstone?: CampaignArchiveTombstone }>(`/api/campaigns/${props.campaign.id}/archives/${archive.archiveId}/cleanup`, {
      query: { artifactId: response.artifact.id },
    }))
    if (!result)
      return
    cleanups.value = { ...cleanups.value, [archive.archiveId]: result.artifact }
    if (result.tombstone) {
      archives.value = archives.value.filter(candidate => candidate.archiveId !== archive.archiveId)
      tombstones.value = [result.tombstone, ...tombstones.value]
      if (completedArchive.value?.archiveId === archive.archiveId)
        completedArchive.value = undefined
      return
    }
    if (result.artifact.status === 'failed')
      return
    await new Promise(resolve => setTimeout(resolve, 5_000))
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="handleOpenUpdate">
    <DialogContent
      class="campaign-archive-dialog"
      @escape-key-down="blockInteractOutsideWhileBusy"
      @pointer-down-outside="blockInteractOutsideWhileBusy"
    >
      <DialogHeader>
        <div class="archive-heading-meta">
          <span class="archive-status" :data-status="completedArchive?.status">{{ completedArchive ? ARCHIVE_STATUS_LABELS[completedArchive.status] : captionArchive ? '修改版 · 待送审' : '准备送审' }}</span>
          <span v-if="completedArchive || preview">版本 {{ completedArchive?.archiveVersion ?? preview?.manifest.archiveVersion }}</span>
        </div>
        <DialogTitle>{{ completedArchive ? '内容审批' : '预览并送审' }}</DialogTitle>
        <DialogDescription>{{ completedArchive ? '查看本次送审的视频、封面与文案，再决定是否批准。' : '选好本次内容，预览确认后发起审批。' }}</DialogDescription>
      </DialogHeader>

      <div class="archive-dialog-body">
        <section v-if="completedArchive" aria-live="polite">
          <div v-if="reviewPending" class="archive-loading" role="status">
            <RefreshCw :size="20" />正在读取送审内容…
          </div>
          <div v-else-if="reviewError" class="archive-review-error" role="alert">
            <strong>送审预览暂时无法打开</strong>
            <p>未能读取完整的送审内容，请重试后再审批。</p>
            <details><summary>查看错误详情</summary><p>{{ reviewError }}</p></details>
            <Button type="button" variant="outline" @click="reviewAttempt++">
              <RefreshCw :size="15" />重新加载预览
            </Button>
          </div>
          <CampaignArchiveReview v-else-if="archiveReview" :key="completedArchive.archiveId" v-model:editing="captionEditing" :review="archiveReview" :editable="completedArchive.status === 'pending_approval' && !rejecting" :pending="busy" @save-caption="saveCaption" />
          <p v-if="completedArchive.rejection" class="archive-rejection-note">
            修改意见：{{ completedArchive.rejection.reason }}
          </p>
          <details class="archive-technical">
            <summary>版本信息与原件下载</summary>
            <dl><dt>归档编号</dt><dd>{{ completedArchive.archiveId }}</dd><dt>内容校验</dt><dd>{{ completedArchive.manifestHash }}</dd></dl>
            <ArchiveOriginals :key="completedArchive.archiveId" :archive="completedArchive" />
          </details>
        </section>
        <CampaignArchiveReview v-else-if="preview" v-model:editing="captionEditing" :review="preview.review" :editable="Boolean(captionArchive)" :pending="busy" @save-caption="saveCaption" />
        <p v-else-if="captionArchive" class="caption-saved-note" role="status">
          简介已保存到草稿。{{ pending ? '正在生成修改版预览…' : '请重新生成预览后确认送审。' }}
        </p>

        <div v-else class="archive-selection-stack">
          <section class="archive-selection-section">
            <div class="archive-selection-head">
              <strong>选择平台 Markdown</strong>
              <Button v-if="eligiblePlatforms.length && selectedPlatforms.length === 0" type="button" size="sm" variant="outline" @click="selectAllPlatforms">
                全选待归档平台
              </Button>
            </div>
            <label v-for="platform in eligiblePlatforms" :key="platform">
              <Checkbox
                :model-value="selectedPlatforms.includes(platform)"
                @update:model-value="value => setPlatform(platform, value === true)"
              />
              <PlatformLabel :platform="platform" />
            </label>
            <p v-if="!eligiblePlatforms.length">
              当前没有处于“待审批”的平台发布包。
            </p>
            <p v-else-if="!selectedPlatforms.length" class="archive-selection-hint">
              请手动勾选需要本次送审与归档的平台，或点击右上角“全选待归档平台”。
            </p>
          </section>

          <section class="archive-selection-section">
            <label>
              <Checkbox v-model="includeQqGroup" @update:model-value="resetPreview" />
              <span>同时生成 QQ 群独立宣传文案</span>
            </label>
            <div v-if="includeQqGroup" class="archive-handoff-fields">
              <label><span>群文案</span><Textarea v-model="qqBody" rows="5" @input="resetPreview" /></label>
              <label><span>唯一主链接</span><Input v-model="qqDestinationUrl" type="url" @input="resetPreview" /></label>
            </div>
          </section>
        </div>

        <p v-if="errorMessage || driveErrorMessage" class="form-error" role="alert">
          {{ errorMessage || driveErrorMessage }}
        </p>
        <div v-if="cleanupCandidate" class="archive-cleanup-warning" role="alert">
          <Trash2 :size="18" />
          <div class="archive-cleanup-confirm">
            <p><strong>永久清理 {{ cleanupCandidate.archiveVersion }}？</strong><span>canonical 与 ZIP 缓存会删除，原始媒体保留；归档无法恢复。</span></p>
            <label>
              <span>请输入归档版本号 <code>{{ cleanupCandidate.archiveVersion }}</code> 以确认清理：</span>
              <Input v-model="cleanupConfirmInput" :disabled="busy" :placeholder="cleanupCandidate.archiveVersion" />
            </label>
          </div>
        </div>

        <CampaignArchiveHistory
          v-if="!captionEditing && !captionArchive"
          :archives="archives"
          :cleanups="cleanups"
          :downloads="downloads"
          :selected-archive-id="completedArchive?.archiveId"
          :tombstones="tombstones"
          @cleanup="cleanupArchive"
          @download="downloadArchive"
          @select="archive => completedArchive = archive"
        />
      </div>

      <div v-if="rejecting && completedArchive?.status === 'pending_approval'" class="archive-decision-panel">
        <label for="archive-rejection-reason">哪里需要修改？</label>
        <Textarea id="archive-rejection-reason" ref="rejectionTextarea" v-model="rejectionReason" maxlength="600" rows="2" placeholder="例如：封面标题被裁切，请调整后重新送审。" />
      </div>
      <div v-if="publishConfirmPending && completedArchive?.status === 'pending_approval'" class="archive-publish-confirm" role="alert">
        <strong>确认立即批准并发布到 {{ automaticTargetLabels }}？</strong>
        <p>提交后将把当前版本的内容发布至外部平台，外部发布动作不可自动撤回；如需先保存审批记录而不触发外部发布，请点击“仅批准内容”。</p>
      </div>
      <p v-if="publicationBlockingReason && !showPublicationTask" class="archive-blocking-notice" role="status">
        {{ publicationBlockingReason }}
      </p>
      <LocalCodexCampaignPanel v-if="publicationTaskLoaded && automaticPublicationEnabled" v-show="showPublicationTask" :key="publicationTaskVersion" :campaign="props.campaign" :starting="publicationStarting" :blocking-reason="publicationBlockingReason" :startup-error="publicationStartupError" monitor-only @settled="refreshPublicationState" />
      <DialogFooter class="archive-review-footer">
        <p v-if="captionEditing" class="archive-decision-hint">
          编辑完成后，请先保存简介或取消修改。
        </p>
        <template v-else-if="cleanupCandidate">
          <Button type="button" variant="outline" :disabled="busy" @click="cleanupCandidate = undefined">
            取消
          </Button>
          <Button
            :disabled="pending || cleanupConfirmInput.trim() !== cleanupCandidate.archiveVersion"
            type="button"
            variant="danger"
            @click="confirmCleanupArchive"
          >
            <Trash2 :size="16" />确认永久清理
          </Button>
        </template>
        <template v-else-if="completedArchive?.status === 'pending_approval'">
          <p class="archive-decision-hint">
            {{ rejecting ? '修改意见会随本次审批保存。' : publishConfirmPending ? `即将提交到：${automaticTargetLabels}` : '仅批准只保存内容确认；批准并发布会立即提交到平台。' }}
          </p>
          <template v-if="publishConfirmPending">
            <Button :disabled="pending" type="button" variant="outline" @click="publishConfirmPending = false">
              返回
            </Button>
            <Button :disabled="pending || reviewPending || !archiveReview || Boolean(publicationBlockingReason)" type="button" variant="warning" @click="decideArchive('approve', true)">
              确认立即批准并发布
            </Button>
          </template>
          <template v-else>
            <Button v-if="rejecting" :disabled="pending" type="button" variant="ghost" @click="rejecting = false">
              取消
            </Button>
            <Button v-else :disabled="pending" type="button" variant="outline" @click="rejecting = true">
              需要修改
            </Button>
            <Button v-if="rejecting" :disabled="pending || !rejectionReason.trim()" type="button" @click="decideArchive('reject')">
              提交修改意见
            </Button>
            <Button v-else :disabled="pending || reviewPending || !archiveReview" type="button" @click="decideArchive('approve')">
              <ShieldCheck :size="16" />{{ pending ? '正在提交' : '仅批准内容' }}
            </Button>
            <Button v-if="!rejecting && automaticPublicationEnabled && automaticTargets.length === 1" :disabled="pending || reviewPending || !archiveReview || Boolean(publicationBlockingReason)" type="button" variant="warning" @click="publishConfirmPending = true">
              批准并发布
            </Button>
          </template>
        </template>
        <template v-else-if="completedArchive && automaticPublicationEnabled && ['approved', 'partially_published'].includes(completedArchive.status)">
          <Button variant="outline" :aria-expanded="showPublicationTask" @click="showPublicationTask = !showPublicationTask">
            {{ showPublicationTask ? '收起发布任务' : '查看发布任务' }}
          </Button>
          <Button v-for="target in automaticTargets" :key="target.id" :disabled="pending || Boolean(target.platform && publicationBlockReason(target.platform)) || Boolean(target.platform && publicationDispatch(target.platform) && !isPublicationReconciliation(target.platform))" @click="target.platform && publishArchive(target.platform)">
            {{ target.platform && isPublicationReconciliation(target.platform) ? '核对' : '发布到' }} <PlatformLabel :platform="target.platform!" />
          </Button>
        </template>
        <Button v-else-if="completedArchive" type="button" :disabled="busy" @click="handleOpenUpdate(false)">
          <Check :size="16" />完成
        </Button>
        <template v-else-if="preview">
          <Button :disabled="busy" type="button" variant="outline" @click="captionArchive ? captionEditing = true : preview = undefined">
            {{ captionArchive ? '继续修改简介' : '返回修改' }}
          </Button>
          <Button :disabled="busy" type="button" @click="archiveAndRequestApproval">
            <Archive :size="16" />{{ busy ? '正在校验并归档' : '确认归档并送审' }}
          </Button>
        </template>
        <template v-else>
          <Button type="button" variant="outline" :disabled="busy" @click="handleOpenUpdate(false)">
            取消
          </Button>
          <Button :disabled="pending || selectionCount === 0" type="button" @click="createPreview">
            <ShieldCheck :size="16" />{{ pending ? '正在生成预览' : captionArchive ? '重新生成预览' : `预览 ${selectionCount} 项归档内容` }}
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
:global(.ui-dialog-content.campaign-archive-dialog) { display: flex; flex-direction: column; width: min(1100px, calc(100vw - 40px)); max-height: calc(100dvh - 48px); gap: 0; padding: 0; overflow: hidden; border-radius: 12px; outline: none; }
.ui-dialog-header { flex: none; padding: 24px 60px 22px 28px; gap: 8px; }
.archive-heading-meta { display: flex; align-items: center; gap: 12px; margin-bottom: 4px; color: var(--ink-soft); font-size: var(--text-xs); }
.archive-status { border-radius: 4px; padding: 4px 8px; background: var(--surface-muted); color: var(--ink-soft); }
.archive-status[data-status='pending_approval'] { background: var(--selection-background); color: var(--interactive-strong); }
.archive-status[data-status='published'], .archive-status[data-status='approved'] { color: var(--success); }
.archive-status[data-status='rejected'] { color: var(--danger); }
.archive-dialog-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 28px 24px; }
.archive-review-footer { flex: none; align-items: center; padding: 16px 28px; border-top: 1px solid var(--line); background: var(--surface); }
.caption-saved-note { padding: 28px 0; font-size: 14px; color: var(--ink-soft); }
.archive-decision-hint { flex: 1; margin: 0 12px 0 0; color: var(--ink-soft); font-size: var(--text-xs); line-height: 1.7; }
.archive-technical { margin-top: 28px; padding: 16px 0 4px; border-top: 1px solid var(--line); font-size: var(--text-xs); color: var(--ink-soft); }
.archive-technical summary { cursor: pointer; }
.archive-technical dl { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 8px; padding: 12px; background: var(--surface-muted); border-radius: 5px; line-height: 1.7; }
.archive-technical dd { margin: 0; overflow-wrap: anywhere; font-family: var(--font-mono); }
.archive-loading, .archive-review-error { display: grid; justify-items: center; align-content: center; gap: 16px; min-height: 240px; padding: 24px; color: var(--ink-soft); font-size: 14px; text-align: center; }
.archive-review-error p { margin: 0; overflow-wrap: anywhere; }
.archive-review-error details { max-width: 100%; font-size: var(--text-xs); }
.archive-review-error summary { cursor: pointer; }
.archive-selection-stack { display: grid; gap: 16px; }
.archive-selection-section { display: grid; gap: 12px; padding: 16px; border: 1px solid var(--line); border-radius: 6px; font-size: 14px; }
.archive-selection-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.archive-selection-section > label { display: flex; align-items: center; gap: 8px; }
.archive-selection-section p { margin: 0; color: var(--ink-soft); font-size: var(--text-sm); }
.archive-selection-hint { font-size: var(--text-xs); color: var(--warning); }
.archive-handoff-fields { display: grid; gap: 12px; }
.archive-handoff-fields label { display: grid; gap: 6px; }
.archive-decision-panel { display: grid; gap: 8px; padding: 16px 28px; border-top: 1px solid var(--line); font-size: var(--text-sm); }
.archive-publish-confirm { display: grid; gap: 4px; padding: 12px 28px; border-top: 1px solid rgb(var(--warning-rgb) / 0.35); color: var(--warning); background: rgb(var(--warning-rgb) / 0.08); font-size: var(--text-xs); line-height: 1.6; }
.archive-publish-confirm p { margin: 0; color: var(--ink-soft); }
.archive-blocking-notice { margin: 0; padding: 10px 28px; border-top: 1px solid rgb(var(--warning-rgb) / 0.35); color: var(--warning); background: rgb(var(--warning-rgb) / 0.08); font-size: var(--text-xs); line-height: 1.6; }
.archive-rejection-note { padding: 14px; margin-top: 20px; border-radius: 6px; color: var(--danger); background: var(--surface-muted); font-size: 14px; white-space: pre-wrap; }
.archive-cleanup-warning { display: flex; align-items: flex-start; gap: 10px; padding: 14px; margin-top: 16px; border: 1px solid var(--danger); border-radius: 6px; color: var(--danger); background: rgb(var(--danger-rgb) / 0.05); }
.archive-cleanup-confirm { display: grid; flex: 1; gap: 10px; }
.archive-cleanup-warning p { display: grid; gap: 4px; margin: 0; font-size: var(--text-sm); }
.archive-cleanup-confirm label { display: grid; gap: 6px; color: var(--ink); font-size: var(--text-xs); }
.archive-cleanup-confirm code { font-family: var(--font-mono); color: var(--danger); }
@media (max-width: 720px) {
  :global(.ui-dialog-content.campaign-archive-dialog) { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); }
  .ui-dialog-header { padding: 20px 52px 18px 20px; }
  .archive-dialog-body { padding: 0 20px 20px; }
  .archive-review-footer { flex-direction: row; flex-wrap: wrap; padding: 14px 20px; }
  .archive-review-footer :deep(.ui-button) { flex: 1; width: auto; }
  .archive-decision-hint { flex-basis: 100%; margin: 0 0 4px; }
  .archive-decision-panel, .archive-publish-confirm, .archive-blocking-notice { padding: 14px 20px; }
}
</style>
