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
import { Archive, Check, FileText, Link2, PackageCheck, ShieldCheck, Trash2 } from '@lucide/vue'
import { getCampaignSourceRevision } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, ref, shallowRef, watch } from '#imports'
import { useDriveUpload } from '../../composables/useDriveUpload'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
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
import CampaignArchiveHistory from './CampaignArchiveHistory.vue'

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
const open = defineModel<boolean>('open', { required: true })
const selectedPlatforms = ref<PlatformId[]>([])
const includeQqGroup = shallowRef(false)
const qqBody = shallowRef('')
const qqDestinationUrl = shallowRef('')
const rejectionReason = shallowRef('')
const preview = shallowRef<ArchivePreview>()
const completedArchive = shallowRef<CampaignArchiveRecord>()
const archives = ref<CampaignArchiveRecord[]>([])
const downloads = ref<Record<string, GeneratedDownloadState>>({})
const cleanups = ref<Record<string, GeneratedDownloadState>>({})
const tombstones = ref<CampaignArchiveTombstone[]>([])
const cleanupCandidate = shallowRef<CampaignArchiveRecord>()
const workspaceRevision = shallowRef<CampaignWorkspaceRevision>()
const workingCampaignRevision = shallowRef(props.campaign.revision)
const { errorMessage, pending, run } = useWorkbenchMutation()
const { errorMessage: driveErrorMessage, pending: drivePending, upload } = useDriveUpload(() => `archive:${props.campaign.id}`)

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

watch(open, async (value) => {
  if (!value)
    return
  selectedPlatforms.value = props.initialPlatforms.filter(platform => eligiblePlatforms.value.includes(platform))
  if (!selectedPlatforms.value.length)
    selectedPlatforms.value = [...eligiblePlatforms.value]
  includeQqGroup.value = false
  qqBody.value = `${props.campaign.title}\n\n${props.campaign.summary}\n\n${props.campaign.projectUrl}`
  qqDestinationUrl.value = props.campaign.projectUrl
  preview.value = undefined
  workingCampaignRevision.value = props.campaign.revision
  completedArchive.value = undefined
  rejectionReason.value = ''
  cleanupCandidate.value = undefined
  const result = await run(() => Promise.all([
    $fetch<{ archives: CampaignArchiveRecord[], tombstones: CampaignArchiveTombstone[] }>(`/api/campaigns/${props.campaign.id}/archives`),
    $fetch<CampaignWorkspaceRevision>(`/api/campaigns/${props.campaign.id}/workspace`),
  ]))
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

function setPlatform(platform: PlatformId, selected: boolean): void {
  selectedPlatforms.value = selected
    ? [...new Set([...selectedPlatforms.value, platform])]
    : selectedPlatforms.value.filter(candidate => candidate !== platform)
  preview.value = undefined
}

function resetPreview(): void {
  preview.value = undefined
}

async function createPreview(): Promise<void> {
  const saved = await run(() => $fetch<{ campaign: Campaign, contentRef: CampaignContentRef, handoffs: CampaignShareHandoffDraft[] }>(`/api/campaigns/${props.campaign.id}/handoffs`, {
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
    completedArchive.value = result.archive
    emit('archived')
    return
  }
  preview.value = result
}

async function archiveAndRequestApproval(): Promise<void> {
  const value = preview.value
  if (!value)
    return
  const file = new File([value.artifact.content], value.artifact.name, { type: value.artifact.mediaType })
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
  archives.value = [result.archive, ...archives.value.filter(archive => archive.archiveId !== result.archive.archiveId)]
  emit('archived')
}

async function decideArchive(decision: 'approve' | 'reject'): Promise<void> {
  const archive = completedArchive.value
  if (!archive || archive.status !== 'pending_approval')
    return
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
}

async function confirmCleanupArchive(): Promise<void> {
  const archive = cleanupCandidate.value
  if (!archive)
    return
  cleanupCandidate.value = undefined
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
  <Dialog v-model:open="open">
    <DialogContent class="campaign-archive-dialog">
      <DialogHeader>
        <span class="dialog-signal"><Archive :size="17" /></span>
        <DialogTitle>最终预览并归档</DialogTitle>
        <DialogDescription>只归档本次勾选的 Markdown 与不可变素材引用。普通保存不留历史；此处生成的版本才进入审批。</DialogDescription>
      </DialogHeader>

      <div v-if="completedArchive" class="archive-complete-state">
        <PackageCheck :size="28" />
        <div>
          <strong>归档 {{ completedArchive.archiveVersion }} · {{ completedArchive.status }}</strong>
          <p>内部 ID：{{ completedArchive.archiveId }} · MANIFEST {{ completedArchive.manifestHash.slice(0, 16) }}…</p>
        </div>
      </div>
      <div v-if="completedArchive?.status === 'pending_approval'" class="archive-decision-panel">
        <label><span>驳回原因（驳回时必填）</span><Textarea v-model="rejectionReason" maxlength="600" rows="3" /></label>
      </div>

      <div v-else-if="preview" class="archive-preview-stack">
        <section class="archive-manifest-summary">
          <div><ShieldCheck :size="17" /><strong>{{ preview.manifest.archiveVersion }}</strong></div>
          <span>{{ preview.manifest.platforms.length }} 个平台 · {{ preview.manifest.handoffs.length }} 个交接 · {{ preview.manifest.assets.length }} 项素材</span>
          <code>MANIFEST {{ preview.manifestHash.slice(0, 16) }}…</code>
        </section>

        <details v-for="file in preview.textFiles.filter(item => item.path.endsWith('.md'))" :key="file.path" class="archive-file-preview">
          <summary><FileText :size="15" />{{ file.path }}<code>{{ file.sha256.slice(0, 10) }}</code></summary>
          <pre>{{ file.content }}</pre>
        </details>

        <section v-if="preview.manifest.handoffs.length" class="archive-reference-list">
          <strong>已核对目标链接</strong>
          <a v-for="handoff in preview.manifest.handoffs" :key="handoff.id" :href="handoff.destinationUrl" rel="noreferrer" target="_blank">
            <Link2 :size="14" />{{ handoff.destinationUrl }}
          </a>
        </section>
        <section v-if="preview.manifest.assets.length" class="archive-reference-list">
          <strong>不可变素材引用</strong>
          <code v-for="asset in preview.manifest.assets" :key="asset.assetId">{{ asset.assetId }} · {{ asset.sha256 }}</code>
        </section>
      </div>

      <div v-else class="archive-selection-stack">
        <section class="archive-selection-section">
          <strong>选择平台 Markdown</strong>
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
        <p><strong>永久清理 {{ cleanupCandidate.archiveVersion }}？</strong><span>canonical 与 ZIP 缓存会删除，原始媒体保留；归档无法恢复。</span></p>
      </div>

      <CampaignArchiveHistory
        :archives="archives"
        :cleanups="cleanups"
        :downloads="downloads"
        :selected-archive-id="completedArchive?.archiveId"
        :tombstones="tombstones"
        @cleanup="cleanupArchive"
        @download="downloadArchive"
        @select="archive => completedArchive = archive"
      />

      <DialogFooter>
        <template v-if="cleanupCandidate">
          <Button type="button" variant="outline" @click="cleanupCandidate = undefined">
            取消
          </Button>
          <Button :disabled="pending" type="button" @click="confirmCleanupArchive">
            <Trash2 :size="16" />确认永久清理
          </Button>
        </template>
        <template v-else-if="completedArchive?.status === 'pending_approval'">
          <Button :disabled="pending || !rejectionReason.trim()" type="button" variant="outline" @click="decideArchive('reject')">
            驳回归档
          </Button>
          <Button :disabled="pending" type="button" @click="decideArchive('approve')">
            <ShieldCheck :size="16" />确认批准整包内容
          </Button>
        </template>
        <Button v-else-if="completedArchive" type="button" @click="open = false">
          <Check :size="16" />完成
        </Button>
        <template v-else-if="preview">
          <Button type="button" variant="outline" @click="preview = undefined">
            返回修改
          </Button>
          <Button :disabled="pending || drivePending" type="button" @click="archiveAndRequestApproval">
            <Archive :size="16" />{{ pending || drivePending ? '正在校验并归档' : '确认归档并送审' }}
          </Button>
        </template>
        <template v-else>
          <Button type="button" variant="outline" @click="open = false">
            取消
          </Button>
          <Button :disabled="pending || selectionCount === 0" type="button" @click="createPreview">
            <ShieldCheck :size="16" />{{ pending ? '正在生成预览' : `预览 ${selectionCount} 项归档内容` }}
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.campaign-archive-dialog {
  width: min(880px, calc(100vw - 32px));
}

.archive-selection-stack,
.archive-preview-stack {
  display: grid;
  gap: 12px;
  max-height: min(62vh, 680px);
  overflow: auto;
  padding-right: 4px;
}

.archive-selection-section,
.archive-reference-list,
.archive-manifest-summary,
.archive-file-preview,
.archive-decision-panel,
.archive-complete-state {
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface-soft);
}

.archive-cleanup-warning {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--danger);
  border-radius: 6px;
  color: var(--danger);
}

.archive-cleanup-warning p {
  display: grid;
  gap: 3px;
  margin: 0;
}

.archive-cleanup-warning span {
  color: var(--ink-soft);
  font-size: 0.68rem;
}

.archive-selection-section,
.archive-reference-list,
.archive-manifest-summary,
.archive-decision-panel {
  display: grid;
  gap: 10px;
  padding: 14px;
}

.archive-selection-section > label,
.archive-manifest-summary > div,
.archive-reference-list > a,
.archive-complete-state {
  display: flex;
  align-items: center;
  gap: 9px;
}

.archive-selection-section p,
.archive-complete-state p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.72rem;
}

.archive-handoff-fields {
  display: grid;
  gap: 10px;
  padding: 4px 0 0 27px;
}

.archive-handoff-fields label {
  display: grid;
  gap: 6px;
}

.archive-decision-panel label {
  display: grid;
  gap: 7px;
}

.archive-decision-panel span {
  color: var(--ink-soft);
  font-size: 0.68rem;
}

.archive-handoff-fields span,
.archive-reference-list strong {
  font-size: 0.68rem;
}

.archive-manifest-summary span,
.archive-manifest-summary code,
.archive-reference-list code {
  color: var(--ink-soft);
  font-size: 0.62rem;
}

.archive-file-preview summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 13px;
  cursor: pointer;
}

.archive-file-preview summary code {
  margin-left: auto;
  color: var(--ink-faint);
}

.archive-file-preview pre {
  max-height: 280px;
  margin: 0;
  overflow: auto;
  padding: 14px;
  border-top: 1px solid var(--line);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.64rem;
  line-height: 1.6;
  white-space: pre-wrap;
}

.archive-reference-list a {
  color: var(--signal);
  font-size: 0.7rem;
  overflow-wrap: anywhere;
}

.archive-complete-state {
  padding: 18px;
  color: var(--success);
}
</style>
