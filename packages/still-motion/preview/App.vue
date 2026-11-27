<script setup lang="ts">
import type { PoseOverride, StillMotionDirector, StillMotionRig } from '../src/types'
import { Download, Film, Pause, Play, RefreshCw, RotateCcw, Save } from '@lucide/vue'
import YlfBadge from '@yunlefun/vue/components/YlfBadge.vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfCard from '@yunlefun/vue/components/YlfCard.vue'
import YlfTabs from '@yunlefun/vue/components/YlfTabs.vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { SHOT_MARKERS } from '../src/constants'
import BeatsJsonPanel from './components/BeatsJsonPanel.vue'
import DirectorPanel from './components/DirectorPanel.vue'
import InspectPanel from './components/InspectPanel.vue'
import StageCanvas from './components/StageCanvas.vue'
import WorkbenchSlider from './components/WorkbenchSlider.vue'

interface StageHandle {
  renderAt: (t: number, poseOverride?: PoseOverride) => void
}

const stageRef = useTemplateRef<StageHandle>('stageRef')
const audioRef = useTemplateRef<HTMLAudioElement>('audioRef')

const rig = shallowRef<StillMotionRig | null>(null)
const director = shallowRef<StillMotionDirector | null>(null)
const rawJson = ref('')
const savedHash = ref('')
const hasAudio = ref(false)
const renderRevision = ref(0)

const activeTab = ref('inspect')
const playing = ref(true)
const speedHalf = ref(false)
const position = ref(0)
const stageReady = ref(false)
const busy = ref(false)
const saving = ref(false)
const statusText = ref('正在载入工程配置…')
const errorText = ref('')

const poseOverride = ref<PoseOverride>({
  enabled: false,
  headDeg: 0,
  propDeg: 0,
  expression: 'auto',
  hiddenLayers: [],
})

const duration = computed(() => director.value?.beats.duration ?? 10)
const initialSerialized = ref('')
const dirty = computed(() => {
  if (!director.value)
    return false
  const serialized = `${JSON.stringify(director.value, null, 2)}\n`
  return serialized !== initialSerialized.value
})

const PANEL_TABS = [
  { label: '穿帮体检', value: 'inspect' },
  { label: '光学与分镜', value: 'director' },
  { label: '节拍与 JSON', value: 'beats' },
] as const

async function loadState() {
  busy.value = true
  errorText.value = ''
  try {
    const res = await fetch('/state')
    const data = await res.json()
    if (!res.ok)
      throw new Error(data.error || '加载失败')
    rig.value = data.rig
    director.value = data.director
    hasAudio.value = Boolean(data.hasAudio)
    savedHash.value = data.directorHash
    const text = `${JSON.stringify(data.director, null, 2)}\n`
    rawJson.value = text
    initialSerialized.value = text
    renderRevision.value += 1
    statusText.value = `已加载 ${data.rig.layers.length} 个分层 · 预设 ${data.director.preset}`
  }
  catch (err) {
    errorText.value = err instanceof Error ? err.message : '载入状态失败'
  }
  finally {
    busy.value = false
  }
}

watch(
  director,
  (next) => {
    if (next)
      rawJson.value = `${JSON.stringify(next, null, 2)}\n`
  },
  { deep: true },
)

function syncAudioTime(t: number) {
  const el = audioRef.value
  if (!el || !hasAudio.value)
    return
  if (Math.abs(el.currentTime - t) > 0.14)
    el.currentTime = t
  el.playbackRate = speedHalf.value ? 0.5 : 1.0
  if (playing.value && el.paused)
    void el.play().catch(() => {})
  else if (!playing.value && !el.paused)
    el.pause()
}

function togglePlay() {
  playing.value = !playing.value
  syncAudioTime(position.value)
}

function restart() {
  position.value = 0
  stageRef.value?.renderAt(0, poseOverride.value)
  syncAudioTime(0)
}

function seekTo(t: number) {
  const clamped = Math.max(0, Math.min(duration.value, t))
  position.value = clamped
  stageRef.value?.renderAt(clamped, poseOverride.value)
  syncAudioTime(clamped)
}

function jumpToShot(timeKey: keyof StillMotionDirector['beats'] | null) {
  if (!timeKey || !director.value) {
    seekTo(0.45)
    return
  }
  seekTo(director.value.beats[timeKey] + 0.08)
}

function applyRawJson() {
  errorText.value = ''
  try {
    const parsed = JSON.parse(rawJson.value) as StillMotionDirector
    director.value = parsed
    statusText.value = '已应用编辑器中的 JSON（未保存）'
  }
  catch (err) {
    errorText.value = err instanceof Error ? err.message : 'JSON 格式有误'
  }
}

function downloadJson() {
  if (!director.value)
    return
  const blob = new Blob([`${JSON.stringify(director.value, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'director.json'
  link.click()
  URL.revokeObjectURL(url)
}

async function saveDirector() {
  if (!director.value)
    return
  saving.value = true
  errorText.value = ''
  try {
    const res = await fetch('/director', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-still-motion-preview': '1',
      },
      body: JSON.stringify({
        director: director.value,
        expectedHash: savedHash.value,
      }),
    })
    const data = await res.json()
    if (!res.ok)
      throw new Error(data.error || '保存失败')
    savedHash.value = data.hash
    const text = `${JSON.stringify(data.director, null, 2)}\n`
    director.value = data.director
    initialSerialized.value = text
    rawJson.value = text
    statusText.value = '已安全写回 director.json（已通过哈希冲突校验）'
  }
  catch (err) {
    errorText.value = err instanceof Error ? err.message : '保存失败'
  }
  finally {
    saving.value = false
  }
}

let rafId = 0
let lastTs = 0

function loop(now: number) {
  if (!lastTs)
    lastTs = now
  const dt = Math.min(0.08, (now - lastTs) / 1000) * (speedHalf.value ? 0.5 : 1.0)
  lastTs = now
  if (stageReady.value) {
    if (playing.value) {
      position.value = (position.value + dt) % duration.value
      syncAudioTime(position.value)
    }
    stageRef.value?.renderAt(position.value, poseOverride.value)
  }
  rafId = requestAnimationFrame(loop)
}

onMounted(() => {
  void loadState()
  rafId = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
})
</script>

<template>
  <main class="workbench">
    <header class="header">
      <div>
        <div class="eyebrow">
          <Film :size="16" aria-hidden="true" /> Still-Motion v4 本地导演工作台
        </div>
        <h1>静止系 3D 分层与穿帮体检台</h1>
      </div>

      <div class="header-actions">
        <YlfBadge v-if="director" variant="info" appearance="soft">
          {{ director.preset }}
        </YlfBadge>
        <YlfBadge v-if="dirty" variant="warning" appearance="soft">
          未保存修改
        </YlfBadge>
        <YlfButton size="sm" variant="secondary" :disabled="busy || saving" @click="loadState">
          <template #icon>
            <RefreshCw :size="14" aria-hidden="true" />
          </template>
          重新载入文件
        </YlfButton>
        <YlfButton size="sm" variant="ghost" :disabled="!director" @click="downloadJson">
          <template #icon>
            <Download :size="14" aria-hidden="true" />
          </template>
          导出 JSON
        </YlfButton>
        <YlfButton size="sm" :variant="dirty ? 'primary' : 'secondary'" :loading="saving" :disabled="!dirty || saving" @click="saveDirector">
          <template #icon>
            <Save :size="14" aria-hidden="true" />
          </template>
          保存配置
        </YlfButton>
      </div>
    </header>

    <div class="layout">
      <YlfCard :hoverable="false" padding="0" class="stage-card">
        <StageCanvas
          ref="stageRef"
          :rig="rig"
          :director="director"
          :render-revision="renderRevision"
          @ready="stageReady = true"
          @error="errorText = $event"
        />

        <div class="controls-bar">
          <div class="transport">
            <YlfButton size="sm" :disabled="!stageReady" @click="togglePlay">
              <template #icon>
                <Pause v-if="playing" :size="14" aria-hidden="true" />
                <Play v-else :size="14" aria-hidden="true" />
              </template>
              {{ playing ? '暂停' : '播放' }}
            </YlfButton>
            <YlfButton size="sm" variant="ghost" :disabled="!stageReady" aria-label="回到开头" @click="restart">
              <template #icon>
                <RotateCcw :size="14" aria-hidden="true" />
              </template>
            </YlfButton>
            <YlfButton size="sm" :variant="speedHalf ? 'soft' : 'ghost'" :disabled="!stageReady" @click="speedHalf = !speedHalf">
              {{ speedHalf ? '0.5× 慢放中' : '1.0× 常速' }}
            </YlfButton>
            <output class="time">{{ position.toFixed(2) }} / {{ duration.toFixed(2) }}s</output>
          </div>

          <WorkbenchSlider
            :model-value="[position]"
            :min="0"
            :max="duration"
            :step="0.01"
            :disabled="!stageReady"
            label="时间轴进度"
            @update:model-value="seekTo($event[0])"
          />

          <div class="shot-pills">
            <button
              v-for="shot in SHOT_MARKERS"
              :key="shot.id"
              type="button"
              class="shot-pill"
              :disabled="!stageReady"
              @click="jumpToShot(shot.timeKey)"
            >
              {{ shot.label }}
            </button>
          </div>

          <audio v-if="hasAudio" ref="audioRef" src="/audio" preload="auto" />
        </div>
      </YlfCard>

      <YlfCard :hoverable="false" padding="20px" class="inspector-card">
        <YlfTabs v-model="activeTab" :items="PANEL_TABS">
          <template #inspect>
            <InspectPanel
              v-if="rig"
              v-model="poseOverride"
              :layers="rig.layers"
              :disabled="!stageReady"
            />
          </template>
          <template #director>
            <DirectorPanel
              v-if="director"
              v-model="director"
              :disabled="!stageReady"
            />
          </template>
          <template #beats>
            <BeatsJsonPanel
              v-if="director"
              v-model:director="director"
              v-model:raw-json="rawJson"
              :disabled="!stageReady"
              @apply-json="applyRawJson"
              @download="downloadJson"
            />
          </template>
        </YlfTabs>
      </YlfCard>
    </div>

    <p class="status" role="status">
      {{ statusText }}
    </p>
    <p v-if="errorText" class="error" role="alert">
      {{ errorText }}
    </p>
  </main>
</template>

<style scoped>
.workbench {
  width: min(1240px, 100%);
  margin: 0 auto;
  padding: 28px 24px 40px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.eyebrow {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ylf-c-brand);
  margin-bottom: 4px;
}
h1 {
  margin: 0;
  font: 600 24px/1.3 var(--ylf-font-heading);
}
.header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.layout {
  display: grid;
  grid-template-columns: minmax(320px, 520px) minmax(340px, 1fr);
  gap: 20px;
  align-items: start;
}
.controls-bar {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.transport {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.time {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--ylf-c-text-2);
}
.shot-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.shot-pill {
  cursor: pointer;
  padding: 4px 9px;
  font-size: 11px;
  font-weight: 500;
  border-radius: 999px;
  border: 1px solid var(--ylf-c-border);
  background: var(--ylf-c-surface);
  color: var(--ylf-c-text-2);
  transition: 0.15s ease;
}
.shot-pill:hover:not(:disabled) {
  border-color: var(--ylf-c-brand);
  color: var(--ylf-c-brand);
}
.status {
  margin: 14px 0 0;
  font-size: 12px;
  color: var(--ylf-c-text-3);
}
.error {
  margin: 10px 0 0;
  padding: 12px 14px;
  border: 1px solid var(--ylf-status-danger);
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-status-danger-soft);
  color: var(--ylf-status-danger-text);
  font-size: 13px;
}
@media (max-width: 900px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
