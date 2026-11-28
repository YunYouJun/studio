<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import type { StudioDriveVerifiedUpload } from '../../../shared/drive-upload'
import type { RecordingPreview } from '../../../shared/recording-capture-types'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfCheckbox from '@yunlefun/vue/components/YlfCheckbox.vue'
import { $fetch } from 'ofetch'
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, watch } from 'vue'
import { useDriveUpload } from '../../composables/useDriveUpload'
import { useStudioUser } from '../../composables/useStudioUser'
import { getApiErrorMessage } from '../../utils/api-errors'
import { createCapturedRecordingReceipt, isRecordingArchived, recordingArchiveBlocker, recordingTakeId } from '../../utils/recording-archive'
import { recordingArchiveCheckpoint } from '../../utils/recording-archive-checkpoint'

const props = defineProps<{ recording: RecordingPreview, campaign: Campaign }>()
const emit = defineEmits<{ changed: [], pendingChange: [value: boolean] }>()
const id = useId()
const { user } = useStudioUser()
const pending = shallowRef(false)
const archivedHash = shallowRef('')
const audioHash = shallowRef('')
const reviewed = shallowRef(false)
const error = shallowRef('')
const uploaded = shallowRef<StudioDriveVerifiedUpload>()
const checkpointWarning = shallowRef('')
const { upload, progress, restored, errorMessage: uploadError } = useDriveUpload(() => `recording:${props.campaign.id}:${props.recording.id}`)
const saved = computed(() => !!audioHash.value && (archivedHash.value === audioHash.value || isRecordingArchived(props.recording, props.campaign, audioHash.value)))
const blocker = computed(() => saved.value ? '' : recordingArchiveBlocker(props.recording, props.campaign, audioHash.value))

async function digestAudio(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function checkpointFor(recording: RecordingPreview, sha256: string) {
  let storage: Storage | undefined
  try {
    storage = window.localStorage
  }
  catch { /* Uploading still works when optional local storage is unavailable. */ }
  return recordingArchiveCheckpoint(storage, { userUid: user.value?.uid ?? '', campaignId: props.campaign.id, recordingId: recording.id, sha256 })
}

watch([() => props.recording.blob, () => JSON.stringify(props.recording.source), () => props.recording.recovered, () => user.value?.uid, () => props.campaign.id], async (_value, _previous, onCleanup) => {
  let stale = false
  onCleanup(() => {
    stale = true
  })
  audioHash.value = ''
  archivedHash.value = ''
  uploaded.value = undefined
  reviewed.value = false
  checkpointWarning.value = ''
  try {
    const hash = await digestAudio(props.recording.blob)
    if (!stale) {
      audioHash.value = hash
      uploaded.value = checkpointFor(props.recording, hash).read()
    }
  }
  catch { /* A user-triggered archive retries hashing and reports the failure. */ }
}, { immediate: true })

// Drive may finish a previously interrupted verification before the user clicks again.
// Retain that verified asset immediately, rather than losing it on another refresh.
watch([restored, audioHash], ([verified, hash]) => {
  if (!verified || !hash || verified.sha256.toLowerCase() !== hash.toLowerCase())
    return
  uploaded.value = verified
  if (!checkpointFor(props.recording, hash).write(verified))
    checkpointWarning.value = '已上传原件的重试记录无法保存。请保留此页并完成关联，刷新后可能需要重新上传。'
}, { flush: 'sync' })

watch(pending, value => emit('pendingChange', value), { flush: 'sync' })
function preventLeave(event: BeforeUnloadEvent): void {
  if (pending.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', preventLeave))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', preventLeave)
  emit('pendingChange', false)
})

async function archive(): Promise<void> {
  if (pending.value || saved.value || (props.recording.recovered && !reviewed.value))
    return
  pending.value = true
  error.value = ''
  // Freeze the recording identity for the entire upload and retry sequence.
  const recording = props.recording
  const ownerUid = user.value?.uid
  const campaignId = props.campaign.id
  const unchanged = () => props.recording.blob === recording.blob && props.recording.source === recording.source && props.campaign.id === campaignId && user.value?.uid === ownerUid
  const endpoint = `/api/campaigns/${encodeURIComponent(campaignId)}`
  try {
    const sha256 = await digestAudio(recording.blob)
    let current = await $fetch<Campaign>(endpoint)
    if (!unchanged())
      throw new Error('恢复的录音片段已更新，请重新试听后归档。')
    audioHash.value = sha256
    const checkpoint = checkpointFor(recording, sha256)
    if (isRecordingArchived(recording, current, sha256)) {
      archivedHash.value = sha256
      checkpoint.clear()
      emit('changed')
      return
    }
    const reason = recordingArchiveBlocker(recording, current, sha256)
    if (reason)
      throw new Error(reason)
    uploaded.value ??= checkpoint.read()
    if (!uploaded.value) {
      const file = new File([recording.blob], recording.filename, { type: recording.mimeType, lastModified: Date.parse(recording.recordedAt) })
      const verified = await upload(file, sha256)
      if (verified && !checkpoint.write(verified))
        checkpointWarning.value = '已上传原件的重试记录无法保存。请保留此页并完成关联，刷新后可能需要重新上传。'
      if (!unchanged())
        throw new Error('恢复的录音片段已更新，请重新试听后归档。')
      uploaded.value = verified
      if (!uploaded.value)
        throw new Error(uploadError.value || '原件上传未完成，请重试。')
    }
    current = await $fetch<Campaign>(endpoint)
    if (!unchanged())
      throw new Error('恢复的录音片段已更新，请重新试听后归档。')
    if (!isRecordingArchived(recording, current, sha256)) {
      const receipt = createCapturedRecordingReceipt(recording, current, uploaded.value)
      await $fetch(`${endpoint}/recordings/import`, {
        method: 'POST',
        body: { expectedRevision: current.revision, receipt },
      })
    }
    if (unchanged())
      archivedHash.value = sha256
    checkpoint.clear()
    emit('changed')
  }
  catch (cause) {
    error.value = getApiErrorMessage(cause)
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="recording-archive">
    <p v-if="saved" class="archive-saved" role="status">
      已归档本期 · {{ recordingTakeId(recording) }} · 等待技术处理与试听选用
    </p>
    <template v-else>
      <label v-if="recording.recovered" class="archive-review" :for="`${id}-reviewed`">
        <YlfCheckbox :id="`${id}-reviewed`" v-model="reviewed" :disabled="pending" />已试听恢复片段，确认可归档
      </label>
      <YlfButton size="sm" variant="secondary" :disabled="!!blocker || pending || (recording.recovered && !reviewed)" @click="archive">
        {{ pending ? `正在归档${progress ? ` ${Math.round(progress.percent * 100)}%` : '…'}` : uploaded ? '重试关联本期' : '归档到本期' }}
      </YlfButton>
      <p v-if="blocker" class="archive-note">
        {{ blocker }}
      </p>
      <p v-if="uploaded" class="archive-note">
        原件已上传：{{ uploaded.assetId }}。关联重试会复用这个原件。
      </p>
      <p v-if="checkpointWarning" class="archive-note" role="status">
        {{ checkpointWarning }}
      </p>
      <p v-if="error" class="archive-error" role="alert">
        {{ error }}
      </p>
    </template>
  </div>
</template>

<style scoped>
.recording-archive { display: grid; justify-items: start; gap: 8px; margin-top: 12px; }
.archive-review { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.archive-note, .archive-saved, .archive-error { margin: 0; font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.archive-note { color: var(--ylf-c-text-2); }
.archive-error { color: var(--ylf-c-danger, #b42318); }
</style>
