<script setup lang="ts">
import type { RecordingCaptureSource, RecordingPreview } from '../../../shared/recording-capture-types'
import type { RecordingDeviceReadiness } from '../../../shared/recording-preparation-types'
import { Mic, Pause, Play, Square } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import { RECORDING_TEST_DURATION_MS } from '../../../shared/recording-capture-constants'
import { useBrowserRecording } from '../../composables/useBrowserRecording'
import { recordingBucket } from '../../utils/browser-recording-cache'
import RecordingMicrophoneControls from './RecordingMicrophoneControls.vue'
import RecordingTakePreview from './RecordingTakePreview.vue'

const props = defineProps<{ source: RecordingCaptureSource, denoiseEnabled?: boolean, linked?: boolean, preparing?: boolean, transportLabel?: string, transportDisabled?: boolean }>()
const emit = defineEmits<{
  pendingChange: [value: boolean]
  readyChange: [value: RecordingDeviceReadiness]
  recordingsChange: [value: RecordingPreview[]]
  toggle: []
  test: []
  finish: []
}>()
defineSlots<{ 'recording-actions'?: (props: { recording: RecordingPreview }) => unknown }>()
const { snapshot, recordings, restoring, cacheError, captureCacheMessage, captureCacheState, recoveryAvailable, recoverInterrupted, error, elapsedMs, level, supported, busy, pending, starting, connect, refreshDevices, start, pause, resume, stop, disconnect, downloadAudio, downloadSource, saveToCache, removeRecording } = useBrowserRecording(() => props.source)
const active = busy
const processingIds = shallowRef<string[]>([])
const anyPending = computed(() => pending.value || processingIds.value.length > 0)
const testing = computed(() => snapshot.value.purpose === 'test')
const testSeconds = RECORDING_TEST_DURATION_MS / 1000
const testCount = computed(() => recordings.value.filter(take => take.source.purpose === 'test').length)
const connected = computed(() => !!snapshot.value.deviceLabel && !['idle', 'connecting'].includes(snapshot.value.state))
const takesExpanded = shallowRef(true)
const takesLibrary = useTemplateRef<HTMLDetailsElement>('takesLibrary')
const timer = computed(() => `${String(Math.floor(elapsedMs.value / 60_000)).padStart(2, '0')}:${String(Math.floor(elapsedMs.value / 1000) % 60).padStart(2, '0')}`)
const stateLabel = computed(() => ({ idle: '麦克风未连接', connecting: '正在连接麦克风', ready: '已连接，未录音', recording: testing.value ? '正在试录' : '正在录音', paused: testing.value ? '试录已暂停' : '录音已暂停', stopping: '正在保存片段' })[snapshot.value.state])
watch(anyPending, value => emit('pendingChange', value))
watch([connected, () => snapshot.value.deviceId, () => snapshot.value.deviceLabel], () => {
  emit('readyChange', { connected: connected.value, deviceId: snapshot.value.deviceId, deviceLabel: snapshot.value.deviceLabel })
}, { immediate: true })
watch(recordings, value => emit('recordingsChange', value), { immediate: true })
watch([active, () => props.preparing, () => snapshot.value.state], () => {
  if (active.value || props.preparing) {
    takesExpanded.value = false
    takesLibrary.value?.querySelectorAll('audio').forEach(audio => audio.pause())
  }
})
watch(() => recordings.value.length, (count, previous) => {
  if (count > previous && !active.value && !props.preparing)
    takesExpanded.value = true
})
watch(() => `${recordingBucket(props.source)}:${props.source.contentHash}:${props.source.role}:${props.source.segmentId}`, (current, previous) => {
  if (current !== previous && active.value)
    stop()
})

defineExpose({ snapshot, starting, start: (purpose?: 'test') => start({ ...props.source, purpose }), pause, resume, stop })

function toggle(): void {
  if (props.linked)
    emit('toggle')
  else if (snapshot.value.state === 'ready')
    void start(props.source)
  else if (snapshot.value.state === 'recording')
    pause()
  else if (snapshot.value.state === 'paused')
    resume()
}

function finish(): void {
  if (props.linked)
    emit('finish')
  else
    stop()
}

function toggleLibrary(event: Event): void {
  takesExpanded.value = (event.target as HTMLDetailsElement).open
}

function processingPending(id: string, value: boolean): void {
  processingIds.value = value ? [...new Set([...processingIds.value, id])] : processingIds.value.filter(item => item !== id)
}

function previewPlay(event: Event): void {
  const audio = event.target as HTMLMediaElement
  if (audio.tagName !== 'AUDIO')
    return
  if (active.value || props.preparing) {
    audio.pause()
    return
  }
  const panel = event.currentTarget as HTMLElement
  panel.querySelectorAll('audio').forEach((other) => {
    if (other !== audio)
      other.pause()
  })
}
</script>

<template>
  <section class="capture-panel" aria-label="麦克风与录音" @play.capture="previewPlay">
    <div class="capture-toolbar">
      <div class="capture-heading">
        <Mic :size="17" aria-hidden="true" /><strong>录音</strong>
        <span class="capture-state" :data-recording="snapshot.state === 'recording'" role="status">{{ preparing ? '准备开始录音' : stateLabel }}</span>
      </div>
      <div v-if="connected" class="capture-actions">
        <span class="capture-timer" aria-label="录音时长">{{ timer }}{{ testing ? ` / ${testSeconds} 秒` : '' }}</span>
        <YlfButton v-if="snapshot.state === 'ready' && !preparing" variant="secondary" size="sm" :disabled="starting || restoring || transportDisabled" @click="emit('test')">
          试录 {{ testSeconds }} 秒
        </YlfButton>
        <YlfButton v-if="snapshot.state === 'ready'" size="sm" :disabled="starting || restoring || (linked && transportDisabled)" @click="toggle">
          <template #icon>
            <Mic :size="15" aria-hidden="true" />
          </template>{{ linked ? transportLabel : '开始正式录音' }}
        </YlfButton>
        <YlfButton v-else-if="snapshot.state === 'recording'" variant="secondary" size="sm" @click="toggle">
          <template #icon>
            <Pause :size="15" aria-hidden="true" />
          </template>{{ linked ? '暂停提词与录音' : '暂停录音' }}
        </YlfButton>
        <YlfButton v-else-if="snapshot.state === 'paused'" size="sm" @click="toggle">
          <template #icon>
            <Play :size="15" aria-hidden="true" />
          </template>{{ linked ? '继续提词与录音' : '继续录音' }}
        </YlfButton>
        <YlfButton v-if="busy" variant="danger" appearance="soft" size="sm" :disabled="snapshot.state === 'stopping'" @click="finish">
          <template #icon>
            <Square :size="14" aria-hidden="true" />
          </template>{{ testing ? '结束试录' : '结束录音' }}
        </YlfButton>
      </div>
    </div>
    <RecordingMicrophoneControls :snapshot="snapshot" :supported="supported" :locked="active || !!preparing" :level="level" @connect="connect" @disconnect="disconnect" @refresh="refreshDevices" />
    <p v-if="testing" class="capture-help" role="status">
      试录累计约 {{ testSeconds }} 秒后自动结束；也可提前结束。完成后在下方播放，确认声音清楚再正式录制。
    </p>
    <p v-else-if="connected" class="capture-help">
      {{ linked ? '提词与录音一起开始和暂停。读完保留 3 秒安静，再手动结束录音。' : '独立模式：提词与录音分别控制。录完请试听并下载原件。' }}
    </p>
    <p v-if="active && captureCacheMessage" :class="captureCacheState === 'failed' || captureCacheState === 'unavailable' ? 'capture-error' : 'capture-help'" role="status">
      {{ captureCacheMessage }}
    </p>
    <p v-if="error" class="capture-error" role="alert">
      {{ error }}
    </p>
    <p v-if="restoring" class="capture-help" role="status">
      正在恢复本机录音…
    </p>
    <p v-if="cacheError" class="capture-error" role="alert">
      {{ cacheError }}
    </p>
    <div v-if="recoveryAvailable" class="capture-recovery">
      <p class="capture-help">
        发现可恢复的中断录音。请先结束其他标签页中的录音，再尝试恢复；恢复片段可能不完整，请试听确认。
      </p>
      <YlfButton variant="soft" size="sm" :disabled="active || preparing || restoring" @click="recoverInterrupted">
        恢复中断录音
      </YlfButton>
    </div>
    <details v-if="recordings.length" ref="takesLibrary" class="capture-library" :open="takesExpanded" @toggle="toggleLibrary">
      <summary class="capture-library-summary">
        录音 {{ recordings.length - testCount }} 遍<span v-if="testCount"> · 试录 {{ testCount }} 段</span> · {{ takesExpanded ? '收起试听 / 下载' : '展开试听 / 下载' }}<span v-if="preparing || active">结束当前录音后试听</span>
      </summary>
      <div class="capture-takes">
        <RecordingTakePreview v-for="(recording, index) in recordings" :key="recording.id" :recording="recording" :number="index + 1" :denoise-enabled="denoiseEnabled" :busy="active || preparing" @processing-pending="processingPending(recording.id, $event)" @download="downloadAudio(recording)" @source="downloadSource(recording)" @retry="saveToCache(recording)" @remove="removeRecording(recording)">
          <template v-if="$slots['recording-actions'] && recording.source.purpose !== 'test'" #actions>
            <slot name="recording-actions" :recording="recording" />
          </template>
        </RecordingTakePreview>
      </div>
    </details>
  </section>
</template>

<style scoped>
.capture-panel { padding: 16px 0; font-family: var(--ylf-font-body); color: var(--ylf-c-text); }
.capture-toolbar, .capture-heading, .capture-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.capture-toolbar { justify-content: space-between; }
.capture-heading { gap: 8px; font-size: 13px; }
.capture-heading > svg { color: var(--ylf-c-brand); }
.capture-state, .capture-help { font-size: 12px; color: var(--ylf-c-text-3); }
.capture-state[data-recording='true'] { color: var(--ylf-status-danger-text); }
.capture-timer { font-size: 14px; font-variant-numeric: tabular-nums; min-width: 46px; }
.capture-help { line-height: 1.7; margin: 10px 0 0; }
.capture-error { margin: 12px 0 0; font-size: 13px; color: var(--ylf-status-danger-text); line-height: 1.6; }
.capture-takes { display: grid; gap: 18px; margin-top: 18px; }
.capture-library { margin-top: 14px; }
.capture-library-summary { font-size: 12px; line-height: 1.8; color: var(--ylf-c-text-2); cursor: pointer; }
.capture-library-summary span { color: var(--ylf-c-text-3); margin-left: 12px; }
.capture-recovery { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
@media (max-width: 600px) { .capture-actions { gap: 8px; } .capture-toolbar { gap: 14px; } }
</style>
