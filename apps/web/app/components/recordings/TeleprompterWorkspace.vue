<script setup lang="ts">
import type { RecordingCaptureSource, RecordingPreview } from '../../../shared/recording-capture-types'
import type { RecordingDeviceReadiness } from '../../../shared/recording-preparation-types'
import type { TeleprompterSegment } from '../../../shared/teleprompter-types'
import { Check, ChevronLeft, ChevronRight, Copy, Maximize, Minimize, Pause, Play, RotateCcw } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfCheckbox from '@yunlefun/vue/components/YlfCheckbox.vue'
import YlfSelect from '@yunlefun/vue/components/YlfSelect.vue'
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useRecordingTransport } from '../../composables/useRecordingTransport'
import { useTeleprompter } from '../../composables/useTeleprompter'
import { countSegmentTakes } from '../../utils/teleprompter-progress'
import RecordingCapturePanel from './RecordingCapturePanel.vue'
import RecordingPreparation from './RecordingPreparation.vue'
import TeleprompterControls from './TeleprompterControls.vue'

const props = defineProps<{ segments: TeleprompterSegment[], source: RecordingCaptureSource, denoiseEnabled?: boolean }>()
const emit = defineEmits<{ pendingChange: [value: boolean] }>()
defineSlots<{ 'recording-actions'?: (props: { recording: RecordingPreview }) => unknown }>()
const linkedId = useId()
const role = shallowRef<'author' | 'xiaoyun'>('author')
const index = shallowRef(0)
const focus = shallowRef(false)
const capturePending = shallowRef(false)
const deviceReadiness = shallowRef<RecordingDeviceReadiness>({ connected: false, deviceId: '', deviceLabel: '' })
const capturedTakes = shallowRef<RecordingPreview[]>([])
const feedback = shallowRef('')
const root = useTemplateRef<HTMLElement>('root')
const reader = useTemplateRef<HTMLElement>('reader')
const capturePanel = useTemplateRef<InstanceType<typeof RecordingCapturePanel>>('capturePanel')
const segments = computed(() => props.segments.filter(segment => segment.role === role.value))
const segment = computed(() => segments.value[index.value])
const segmentId = computed(() => segment.value?.id)
const roles = computed(() => [...new Set(props.segments.map(item => item.role))].map(value => ({ value, label: value === 'author' ? '你的台词' : '小云台词' })))
const captureSource = computed(() => ({ ...props.source, role: role.value, segmentId: segment.value?.id, segmentTitle: segment.value?.title }))
const takeCounts = computed(() => countSegmentTakes(capturedTakes.value, captureSource.value))
const recordedCount = computed(() => segments.value.filter(item => takeCounts.value.has(item.id)).length)
const currentTakes = computed(() => (segment.value && takeCounts.value.get(segment.value.id)) || 0)
const options = computed(() => segments.value.map((item, i) => {
  const takes = takeCounts.value.get(item.id)
  return { value: String(i), label: `${String(i + 1).padStart(2, '0')} ${item.title}${item.candidate ? '（候选）' : ''}${takes ? ` · 已录 ${takes} 遍` : ''}` }
}))
const prompter = useTeleprompter(reader, segmentId)
const { preferences, state, countdown, progress, height, status, reset, stop, updateProgress } = prompter
const { linked, preparing, busy: recording, locked, disabled: transportDisabled, playLabel, tail, toggle, startTest, pause, finish } = useRecordingTransport(() => capturePanel.value, prompter)

watch(() => capturePending.value || preparing.value, value => emit('pendingChange', value))
// Only announce takes that just finished here, not takes restored from the browser cache on load.
function finishedJustNow(id: string): boolean {
  return capturedTakes.value.some(take => take.source.segmentId === id && take.source.purpose !== 'test'
    && Date.now() - Date.parse(take.recordedAt) - take.durationMs < 60_000)
}
watch([segmentId, currentTakes], ([id, count], [previousId, previousCount]) => {
  if (!id || id !== previousId || count <= previousCount || !segment.value || !finishedJustNow(id))
    return
  feedback.value = index.value < segments.value.length - 1
    ? `「${segment.value.title}」已录 ${count} 遍。试听确认后，按 → 进入下一段。`
    : `最后一段已录 ${count} 遍。本角色已录 ${recordedCount.value} / ${segments.value.length} 段，记得下载原件。`
})

function choose(value: string | undefined): void {
  if (locked.value) {
    feedback.value = '请先结束录音或取消准备，再切换段落。每一遍录音只关联当前段落。'
    return
  }
  const next = Number(value)
  if (Number.isInteger(next) && next >= 0 && next < segments.value.length) {
    stop('ready')
    index.value = next
    feedback.value = ''
    reset()
  }
}

function resetPosition(): void {
  if (locked.value) {
    feedback.value = '请先结束这遍录音，再回到开头重录。'
    return
  }
  reset()
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(segments.value.flatMap(item => item.paragraphs).join('\n\n'))
    feedback.value = '已复制口播正文'
  }
  catch { feedback.value = '无法访问剪贴板，请选中正文复制。' }
}

function keyboard(event: KeyboardEvent): void {
  if (!root.value?.getClientRects().length || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey)
    return
  if (event.key === 'Escape') {
    focus.value = false
    if (['running', 'countdown', 'starting'].includes(state.value) || tail.value)
      pause()
    return
  }
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, select, textarea, audio, summary, a, [contenteditable], [role="slider"], [role="combobox"], [role="checkbox"], [role="listbox"]'))
    return
  if (event.key === ' ') {
    event.preventDefault()
    toggle()
  }
  else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    choose(String(index.value - 1))
  }
  else if (event.key === 'ArrowRight') {
    event.preventDefault()
    choose(String(index.value + 1))
  }
  else if (event.key.toLowerCase() === 'r') {
    event.preventDefault()
    resetPosition()
  }
}

watch(role, () => {
  index.value = 0
  reset()
})
watch(() => props.segments, () => {
  index.value = Math.min(index.value, Math.max(0, segments.value.length - 1))
  reset()
})
watch(() => [props.source.revision, props.source.contentHash, props.source.artifactRef, props.source.campaignId, props.source.sourceUrl], () => {
  if (recording.value)
    finish()
  reset()
})
onMounted(() => window.addEventListener('keydown', keyboard))
onBeforeUnmount(() => window.removeEventListener('keydown', keyboard))
</script>

<template>
  <section ref="root" class="teleprompter" :class="{ 'tp-focus': focus }" aria-label="提词与录音">
    <header class="tp-header">
      <div><span class="tp-eyebrow">STUDIO / RECORDING</span><h2>把这段故事，讲给大家听。</h2><p>{{ source.label }} · 已录 <strong class="tp-recorded">{{ recordedCount }}</strong> / {{ segments.length }} 段</p></div>
      <div class="tp-header-actions">
        <YlfSelect v-if="roles.length > 1" v-model="role" :options="roles" size="sm" :disabled="locked" aria-label="提词角色" />
        <YlfButton variant="ghost" size="sm" :disabled="!segments.length" @click="copy">
          <template #icon>
            <Copy :size="14" />
          </template>复制正文
        </YlfButton>
        <YlfButton variant="soft" size="sm" :aria-pressed="focus" @click="focus = !focus">
          <template #icon>
            <Minimize v-if="focus" :size="14" /><Maximize v-else :size="14" />
          </template>{{ focus ? '退出专注' : '专注模式' }}
        </YlfButton>
      </div>
    </header>
    <RecordingPreparation :source="captureSource" :device="deviceReadiness" :recordings="capturedTakes" :busy="locked" />
    <div class="tp-capture">
      <label class="tp-linked" :for="linkedId">
        <YlfCheckbox :id="linkedId" v-model="linked" :disabled="locked || state === 'running'" />提词与录音联动
        <span>{{ linked ? '倒计时后一起开始' : '独立控制提词和录音' }}</span>
      </label>
      <RecordingCapturePanel ref="capturePanel" :source="captureSource" :denoise-enabled="denoiseEnabled" :linked="linked" :preparing="preparing" :transport-label="playLabel" :transport-disabled="transportDisabled || !segment" @toggle="toggle" @test="startTest" @finish="finish" @pending-change="capturePending = $event" @ready-change="deviceReadiness = $event" @recordings-change="capturedTakes = $event">
        <template v-if="$slots['recording-actions']" #recording-actions="{ recording: take }">
          <slot name="recording-actions" :recording="take" />
        </template>
      </RecordingCapturePanel>
    </div>
    <p v-if="locked" class="tp-lock-note" role="status">
      {{ recording ? '当前段落已锁定。请先结束这遍录音，再切段或重读。' : '准备开始录音，取消准备后可切换段落。' }}
    </p>
    <template v-if="segment">
      <div class="tp-layout">
        <nav class="tp-segments" aria-label="录音段落">
          <template v-for="(item, i) in segments" :key="item.id">
            <p v-if="i === 0 || item.chapter !== segments[i - 1]?.chapter" class="tp-chapter">
              {{ item.chapter }}
            </p>
            <YlfButton variant="ghost" :round="false" size="sm" class="tp-segment" :disabled="locked" :aria-current="i === index ? 'step' : undefined" @click="choose(String(i))">
              <span class="tp-number">{{ String(i + 1).padStart(2, '0') }}</span><span>{{ item.title }}</span>
              <span class="tp-segment-meta">
                <small v-if="item.candidate">候选</small>
                <small v-if="takeCounts.get(item.id)" class="tp-take-count" :title="`已录 ${takeCounts.get(item.id)} 遍`"><Check :size="11" aria-hidden="true" />{{ takeCounts.get(item.id) }}<span class="sr-only">遍已录</span></small>
              </span>
            </YlfButton>
          </template>
        </nav>
        <div class="tp-main">
          <div class="tp-mobile-select">
            <YlfSelect :model-value="String(index)" :options="options" :disabled="locked" size="sm" aria-label="录音段落" @update:model-value="choose" />
          </div>
          <div class="tp-reader-head">
            <span>{{ String(index + 1).padStart(2, '0') }} / {{ segments.length }} · {{ segment.chapter }}</span><strong>{{ segment.title }}</strong><span v-if="currentTakes" class="tp-take-note">本段已录 {{ currentTakes }} 遍</span><span role="status">{{ tail ? '已读完，仍在录音；留 3 秒安静后结束' : status }}</span>
          </div>
          <div class="tp-reader-wrap">
            <div ref="reader" class="tp-reader" tabindex="0" aria-label="提词正文" @scroll="updateProgress" @wheel="state === 'running' && pause()" @touchstart="state === 'running' && pause()">
              <div class="tp-script" :class="{ mirrored: preferences.mirror }" :style="{ fontSize: `${preferences.font}px` }">
                <div :style="{ height: `${height * 0.22}px` }" aria-hidden="true" />
                <p v-for="(paragraph, i) in segment.paragraphs" :key="i">
                  {{ paragraph }}
                </p>
                <div :style="{ height: `${height * 0.8}px` }" aria-hidden="true" />
              </div>
            </div>
            <div v-if="countdown" class="tp-countdown" role="status" aria-label="提词倒计时">
              {{ countdown }}
            </div>
            <div class="tp-progress" role="progressbar" aria-label="本段提词进度" :aria-valuenow="Math.round(progress)" :aria-valuemin="0" :aria-valuemax="100">
              <span :style="{ width: `${progress}%` }" />
            </div>
          </div>
          <div class="tp-transport">
            <div class="tp-transport-actions">
              <YlfButton variant="secondary" size="sm" :disabled="locked || index === 0" @click="choose(String(index - 1))">
                <template #icon>
                  <ChevronLeft :size="15" />
                </template>上一段
              </YlfButton>
              <YlfButton v-if="!linked" size="sm" :disabled="transportDisabled" :aria-pressed="state === 'running'" @click="toggle">
                <template #icon>
                  <Pause v-if="state === 'running'" :size="15" /><Play v-else :size="15" />
                </template>{{ playLabel }}
              </YlfButton>
              <YlfButton variant="secondary" size="sm" :disabled="locked || index === segments.length - 1" @click="choose(String(index + 1))">
                下一段<ChevronRight :size="15" />
              </YlfButton>
              <YlfButton variant="ghost" size="sm" :disabled="locked" @click="resetPosition">
                <template #icon>
                  <RotateCcw :size="14" />
                </template>回到开头
              </YlfButton>
            </div>
            <span class="tp-shortcuts">空格 {{ linked ? '联动开始 / 暂停' : '提词开始 / 暂停' }} · ← → 切段 · R 重读</span>
          </div>
          <TeleprompterControls v-model="preferences" />
          <p class="tp-hint">
            {{ segment.hint }}
          </p>
          <details v-if="segment.cues?.length" class="tp-cues">
            <summary>演出提示 · 不口播</summary><p v-for="(cue, i) in segment.cues" :key="i">
              {{ cue }}
            </p>
          </details>
        </div>
      </div>
    </template>
    <p v-else class="tp-empty">
      没有识别到明确的作者段落，请核对完整脚本。可用「### 镜头名 / 作者」标注真人口播。
    </p>
    <p v-if="feedback" class="tp-feedback" role="status">
      {{ feedback }}
    </p>
  </section>
</template>

<style scoped>
.teleprompter { min-width: 0; border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius-lg); background: var(--ylf-c-surface); color: var(--ylf-c-text); font-family: var(--ylf-font-body); padding: 24px; }
.tp-header, .tp-header-actions, .tp-reader-head, .tp-transport, .tp-transport-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.tp-header { justify-content: space-between; gap: 18px; }
.tp-eyebrow { color: var(--ylf-c-brand); font-size: 12px; letter-spacing: .06em; font-weight: 600; }
.tp-header h2 { margin: 8px 0; font-size: clamp(20px, 2.3vw, 26px); font-weight: 600; letter-spacing: -.025em; }
.tp-header p { margin: 0; color: var(--ylf-c-text-3); font-size: 12px; }
.tp-capture { margin: 20px 0 22px; border-block: 1px solid var(--ylf-c-border); }
.tp-linked { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 16px; font-size: 12px; cursor: pointer; }
.tp-linked span { color: var(--ylf-c-text-3); }
.tp-lock-note { margin: -8px 0 18px; color: var(--ylf-c-text-2); font-size: 12px; line-height: 1.7; }
.tp-layout { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 24px; }
.tp-segments { display: flex; flex-direction: column; gap: 4px; max-height: 640px; overflow-y: auto; padding-right: 6px; }
.tp-chapter { font-size: 12px; color: var(--ylf-c-text-3); margin: 16px 10px 5px; }
.tp-chapter:first-child { margin-top: 4px; }
.tp-segment { justify-content: flex-start; text-align: left; width: 100%; flex-shrink: 0; min-height: 38px; height: auto; white-space: normal; }
.tp-segment[aria-current] { color: var(--ylf-c-brand); background: var(--ylf-c-brand-soft); }
.tp-segment :deep(.ylf-button__label) { display: flex; align-items: center; gap: 8px; width: 100%; line-height: 1.5; }
.tp-number { font-size: 12px; font-variant-numeric: tabular-nums; opacity: .65; }
.tp-segment-meta { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
.tp-segment small { font-size: 12px; opacity: .7; }
.tp-segment .tp-take-count { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--ylf-status-success-text); opacity: 1; }
.tp-recorded { color: var(--ylf-c-text); font-weight: 600; font-variant-numeric: tabular-nums; }
.tp-take-note { color: var(--ylf-status-success-text); font-size: 12px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.tp-main { min-width: 0; }
.tp-mobile-select { display: none; margin-bottom: 12px; }
.tp-reader-head { justify-content: space-between; padding: 0 0 12px; font-size: 12px; }
.tp-reader-head > span { color: var(--ylf-c-text-3); font-size: 12px; }
.tp-reader-head > strong { margin-right: auto; font-weight: 500; }
.tp-reader-wrap { position: relative; overflow: hidden; border-radius: var(--ylf-radius); background: #111a2a; color: #f8fafc; }
.tp-reader { height: min(55vh, 560px); min-height: 300px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #34435a transparent; }
.tp-reader:focus-visible { outline: 2px solid var(--ylf-c-brand); outline-offset: -2px; }
.tp-script { padding: 0 clamp(24px, 4vw, 60px); font-weight: 500; line-height: 1.7; overflow-wrap: anywhere; }
.tp-script p { margin: 0 0 .85em; white-space: pre-wrap; }
.tp-script.mirrored { transform: scaleX(-1); }
.tp-countdown { position: absolute; inset: 0; display: grid; place-items: center; font-size: 96px; font-weight: 700; background: rgb(17 26 42 / .9); pointer-events: none; }
.tp-progress { height: 3px; background: #26344b; }
.tp-progress span { display: block; height: 100%; background: var(--ylf-palette-blue); }
.tp-transport { justify-content: space-between; margin-top: 14px; }
.tp-transport-actions { gap: 8px; }
.tp-shortcuts { font-size: 12px; color: var(--ylf-c-text-3); }
.tp-hint { margin: 0; padding: 12px 14px; border-radius: var(--ylf-radius-sm); color: var(--ylf-c-text-2); background: var(--ylf-c-bg-soft); font-size: 12px; line-height: 1.7; }
.tp-cues { margin-top: 12px; color: var(--ylf-c-text-3); font-size: 12px; line-height: 1.8; }
.tp-cues summary { cursor: pointer; }
.tp-cues p { margin: 8px 0; }
.tp-empty, .tp-feedback { font-size: 13px; line-height: 1.8; }
.tp-feedback { color: var(--ylf-c-brand); margin-bottom: 0; }
.tp-focus { position: fixed; z-index: 70; inset: 0; overflow-y: auto; overscroll-behavior: contain; border-radius: 0; padding: 20px clamp(18px, 5vw, 80px); }
.tp-focus .tp-segments { display: none; }
.tp-focus .tp-layout { grid-template-columns: minmax(0, 1fr); max-width: 1100px; margin: auto; }
.tp-focus .tp-mobile-select { display: block; }
.tp-focus .tp-reader { height: calc(100dvh - 200px); min-height: 360px; max-height: 820px; }
@media (max-width: 900px) { .tp-layout { grid-template-columns: minmax(0, 1fr); gap: 0; } .tp-segments { display: none; } .tp-mobile-select { display: block; } .tp-mobile-select :deep(.ylf-select__trigger) { width: 100%; } }
@media (max-width: 600px) { .teleprompter { padding: 16px; } .tp-header-actions { gap: 6px; } .tp-script { padding-inline: 22px; } .tp-reader-head { gap: 8px; } .tp-shortcuts { display: none; } .tp-transport-actions { gap: 6px; } }
</style>
