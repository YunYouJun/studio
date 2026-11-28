<script setup lang="ts">
import type { Campaign, RecordingTakeReceipt } from '@yunyoujun/studio-core'
import type { StudioDriveVerifiedUpload } from '#shared/drive-upload'
import { getCampaignSourceRevision } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { onBeforeUnmount, shallowRef, useTemplateRef } from 'vue'
import { STUDIO_DRIVE_MAX_UPLOAD_BYTES } from '#shared/drive-upload'
import { useDriveUpload } from '../../composables/useDriveUpload'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Button } from '../ui/button'

const props = defineProps<{ campaign: Campaign }>()
const emit = defineEmits<{ changed: [] }>()
const { upload, progress, errorMessage: uploadError } = useDriveUpload(() => `recording:${props.campaign.id}`)
const file = shallowRef<File>()
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const previewUrl = shallowRef('')
const durationMs = shallowRef(0)
const pending = shallowRef(false)
const errorMessage = shallowRef('')
const successMessage = shallowRef('')
const uploaded = shallowRef<StudioDriveVerifiedUpload>()
const takeId = shallowRef('')
const sourceRevision = shallowRef(0)

function releasePreview(): void {
  if (previewUrl.value)
    URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

function chooseFile(event: Event): void {
  const selected = (event.target as HTMLInputElement).files?.[0]
  releasePreview()
  file.value = undefined
  uploaded.value = undefined
  durationMs.value = 0
  errorMessage.value = ''
  successMessage.value = ''
  if (!selected)
    return
  if (!/\.(?:m4a|mp3|wav|aac|ogg|flac|webm)$/iu.test(selected.name) || !selected.size || selected.size > STUDIO_DRIVE_MAX_UPLOAD_BYTES) {
    errorMessage.value = '请选择符合 COS 单对象上限的非空录音文件（如 iPhone 导出的 .m4a）。'
    return
  }
  file.value = selected
  takeId.value = `narration-${crypto.randomUUID()}`
  sourceRevision.value = getCampaignSourceRevision(props.campaign)
  previewUrl.value = URL.createObjectURL(selected)
}

function readDuration(event: Event): void {
  const seconds = (event.target as HTMLAudioElement).duration
  durationMs.value = Number.isFinite(seconds) && seconds > 0 && seconds <= 86400 ? Math.round(seconds * 1000) : 0
}

async function importFile(): Promise<void> {
  if (pending.value)
    return
  if (!file.value) {
    errorMessage.value = '请先选择要导入的录音文件。'
    return
  }
  if (!durationMs.value) {
    errorMessage.value = '尚未读取到录音时长，请等待音频加载或换用 Safari / M4A / WAV 文件。'
    return
  }
  pending.value = true
  errorMessage.value = ''
  const campaign = props.campaign
  try {
    if (sourceRevision.value !== getCampaignSourceRevision(campaign))
      throw new Error('本期文案版本已变化，请核对录音内容后重新选择文件。')
    if (!uploaded.value) {
      uploaded.value = await upload(file.value)
      if (!uploaded.value)
        throw new Error(uploadError.value || '上传未完成，请重试；原始录音仍在你的电脑上。')
    }
    const receipt: RecordingTakeReceipt = {
      schemaVersion: 1,
      kind: 'recording-take',
      campaignId: campaign.id,
      sourceRevision: getCampaignSourceRevision(campaign),
      takeId: takeId.value,
      role: 'narration',
      status: 'captured',
      durationMs: durationMs.value,
      original: { assetId: uploaded.value.assetId, provider: 'drive', kind: 'audio', label: file.value.name.slice(0, 120), sha256: uploaded.value.sha256 },
      operations: [],
      quality: {},
      warnings: ['原始录音已保存；尚未检查响度、削波或执行降噪。'],
    }
    await $fetch(`/api/campaigns/${encodeURIComponent(campaign.id)}/recordings/import`, {
      method: 'POST',
      body: { expectedRevision: campaign.revision, receipt },
    })
    successMessage.value = `已归档 ${file.value.name}。下一步：技术处理后 A/B 试听，再选为当前 Take。`
    file.value = undefined
    uploaded.value = undefined
    if (fileInput.value)
      fileInput.value.value = ''
    releasePreview()
    emit('changed')
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
    if (uploaded.value)
      emit('changed')
  }
  finally {
    pending.value = false
  }
}

onBeforeUnmount(releasePreview)
</script>

<template>
  <section class="recording-upload" aria-label="从 iPhone 导入旁白">
    <h3>iPhone 录音 → 本期旁白</h3>
    <ol>
      <li>在安静房间用「语音备忘录」录制，手机距嘴约 15–20 cm、略偏侧；开头结尾留 3 秒安静，录两遍。</li>
      <li>重命名为「本期主题-开场-take01」，点分享 → AirDrop → Mac；保留原始 .m4a，不先降噪或裁剪。</li>
      <li>在下方选择收到的文件，试听后导入。每遍单独上传，原件保存在 Drive / COS，不放进 Git。</li>
    </ol>
    <label>选择原始录音 <input ref="fileInput" type="file" accept=".m4a,.mp3,.wav,.aac,.ogg,.flac,.webm" :disabled="pending" @change="chooseFile"></label>
    <audio v-if="previewUrl" :key="previewUrl" :src="previewUrl" controls preload="metadata" aria-label="本地原始录音试听" @loadedmetadata="readDuration" @durationchange="readDuration" @error="errorMessage = '浏览器无法读取这份录音，请换用 Safari 或导出为 M4A / WAV。'" />
    <p v-if="file && !durationMs">
      等待读取录音时长；如读取失败，请换用 Safari 或 M4A / WAV 文件。
    </p>
    <Button :disabled="pending" @click="importFile">
      {{ pending ? `正在导入${progress ? ` ${Math.round(progress.percent * 100)}%` : '…'}` : uploaded ? '重试关联本期（不重复上传）' : '上传原件并关联本期' }}
    </Button>
    <p v-if="uploaded">
      原件已上传：<code>{{ uploaded.assetId }}</code>。若关联失败，请保留此页面，刷新本期数据后重试。
    </p>
    <p v-if="errorMessage" class="form-error" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="successMessage" role="status">
      {{ successMessage }}
    </p>
  </section>
</template>

<style scoped>
.recording-upload { display: grid; gap: 12px; padding: 18px; border: 1px solid var(--line); border-radius: 12px; }
.recording-upload h3, .recording-upload p { margin: 0; }
.recording-upload ol { margin: 0; padding-left: 22px; line-height: 1.8; }
.recording-upload label { display: grid; gap: 8px; }
.recording-upload audio { width: 100%; }
</style>
