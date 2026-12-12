<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { PortraitDeviceId, PortraitMediaItem, PortraitPlatformMode, PortraitPointVerdict, PortraitRect } from '#shared/portrait-preview'
import type { PortraitMediaMeta } from '../../composables/usePortraitPreviewState'
import {
  Activity,
  Crosshair,
  Film,
  FlaskConical,
  Image as ImageIcon,
  Keyboard,
  LayoutGrid,
  MonitorSmartphone,
  Pause,
  Play,
  RefreshCw,
  ScanLine,
  ScanSearch,
  StepBack,
  StepForward,
  TriangleAlert,
  Upload,
  Volume2,
  VolumeX,
} from '@lucide/vue'
import { computed, onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { classifyPortraitPoint, PORTRAIT_CANVAS, PORTRAIT_DEVICE_PRESETS, PORTRAIT_PLATFORM_META, PORTRAIT_SAFE_ZONES } from '#shared/portrait-preview'
import {
  formatPortraitBytes,
  formatPortraitTimecode,
  PORTRAIT_COMPARE_MODES,
  PORTRAIT_PLAYBACK_RATES,
  PORTRAIT_PREVIEW_FPS,
  usePortraitPreviewState,
} from '../../composables/usePortraitPreviewState'
import { PLATFORM_ICON_CLASSES, PLATFORM_ICON_COLORS } from '../../constants/platforms'
import RecordingSlider from '../recordings/RecordingSlider.vue'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import PortraitPhoneStage from './PortraitPhoneStage.vue'

interface PortraitStageHandle {
  getVideoElement: () => HTMLVideoElement | null | undefined
  seekTo: (time: number) => void
  stepFrames: (delta: number) => void
  togglePlay: () => void
}

type StressToggleKey = 'aiNotice' | 'captionLong' | 'friendLikes' | 'safeOverlay'
type Severity = PortraitPointVerdict['severity']

const props = defineProps<{ initialLabel?: string, initialSrc?: string }>()

const state = usePortraitPreviewState()
const {
  activeMedia,
  aspect,
  currentTime,
  device,
  devicePreset,
  duration,
  hover,
  isVideo,
  layout,
  localMedia,
  mediaError,
  mediaItems,
  mediaLoading,
  mediaMeta,
  mode,
  muted,
  playbackRate,
  playing,
  queryMedia,
  selectedUrl,
  stress,
} = state

const MODE_TAB_LABELS: Record<PortraitPlatformMode, string> = {
  'douyin-viewer': '抖音 · 观众视角',
  'douyin-owner': '抖音 · 作者视角',
  'xhs-video': '小红书 · 视频页',
  'xhs-feed': '小红书 · 发现流 3:4',
}
const DEVICE_SHORT_LABELS: Record<PortraitDeviceId, string> = {
  'iphone-195-9': 'iPhone',
  'android-20-9': 'Android',
  'standard-9-16': '标准',
}
const CATEGORY_LABELS: Record<PortraitMediaItem['category'], string> = {
  local: '本地文件',
  qa: 'QA 静帧',
  render: '成片渲染',
}
const SEVERITY_LABELS: Record<Severity, string> = { caution: '注意', danger: '遮挡', safe: '安全' }
const SEVERITY_BADGES: Record<Severity, 'success' | 'warning' | 'danger'> = { caution: 'warning', danger: 'danger', safe: 'success' }
const STRESS_OPTIONS: readonly { description: string, key: StressToggleKey, label: string }[] = [
  { key: 'captionLong', label: '3 行长文案压力', description: '底部标题与文案撑满 3 行' },
  { key: 'aiNotice', label: 'AI 声明底栏', description: '平台追加的 AI 生成内容标识' },
  { key: 'friendLikes', label: '左侧好友赞 + 弹幕', description: '作者态左下头像与弹幕入口' },
  { key: 'safeOverlay', label: '安全区工程叠加', description: '显示三段安全线（O）' },
]

function span(start: number, size: number): string {
  return `${start}–${start + size}`
}
function zoneSeverity(rect: PortraitRect): Severity {
  return classifyPortraitPoint(rect.x + rect.width / 2, rect.y + rect.height / 2).severity
}
const zones = PORTRAIT_SAFE_ZONES
const captionRect: PortraitRect = { x: 0, y: zones.captionCeilingY, width: PORTRAIT_CANVAS.width, height: PORTRAIT_CANVAS.height - zones.captionCeilingY }
const SAFE_ZONE_LEGEND: readonly { label: string, range: string, severity: Severity }[] = [
  { label: '顶部状态 / 频道栏', range: `y ${span(0, zones.topChrome.height)}`, severity: zoneSeverity(zones.topChrome) },
  { label: '上半屏主视觉', range: `y ${span(zones.upper.y, zones.upper.height)} · x ${span(zones.upper.x, zones.upper.width)}`, severity: zoneSeverity(zones.upper) },
  { label: '中下交互避让', range: `y ${span(zones.lowerMid.y, zones.lowerMid.height)} · x ${span(zones.lowerMid.x, zones.lowerMid.width)}`, severity: zoneSeverity(zones.lowerMid) },
  { label: '最下双边避让', range: `y ${span(zones.lowerSafe.y, zones.lowerSafe.height)} · x ${span(zones.lowerSafe.x, zones.lowerSafe.width)}`, severity: zoneSeverity(zones.lowerSafe) },
  { label: '左下好友栏', range: `x ≤ ${zones.leftFriendRail.width} · y ≥ ${zones.leftFriendRail.y}`, severity: zoneSeverity(zones.leftFriendRail) },
  { label: '右侧互动列', range: `x ≥ ${zones.rightActionRail.x} · y ≥ ${zones.rightActionRail.y}`, severity: zoneSeverity(zones.rightActionRail) },
  { label: '字幕硬上限以下', range: `y ≥ ${zones.captionCeilingY}`, severity: zoneSeverity(captionRect) },
]

const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const stageHandles = new Map<string, PortraitStageHandle>()
const dragDepth = shallowRef(0)
const dragActive = computed(() => dragDepth.value > 0)

const masterKey = computed(() => layout.value === 'compare' ? PORTRAIT_COMPARE_MODES[0]! : 'single')
const frameDuration = 1 / PORTRAIT_PREVIEW_FPS
const scrubTime = computed({
  get: () => Math.min(currentTime.value, duration.value || currentTime.value),
  set: (value: number) => seekAll(value),
})
const renderItems = computed(() => mediaItems.value.filter(item => item.category === 'render'))
const qaItems = computed(() => mediaItems.value.filter(item => item.category === 'qa'))
const recentItems = computed(() => mediaItems.value.slice(0, 8))
const cropPixels = computed(() => Math.round(PORTRAIT_CANVAS.width * devicePreset.value.cropPerSidePct / 100))
const activeSourceLabel = computed(() => activeMedia.value ? CATEGORY_LABELS[activeMedia.value.category] : '未选择')

function bindStage(key: string, element: Element | ComponentPublicInstance | null): void {
  if (element && 'seekTo' in element)
    stageHandles.set(key, element as unknown as PortraitStageHandle)
  else
    stageHandles.delete(key)
}

function seekAll(time: number): void {
  const limit = duration.value > 0 ? duration.value : Number.POSITIVE_INFINITY
  const next = Math.min(Math.max(0, time), limit)
  currentTime.value = next
  for (const handle of stageHandles.values())
    handle.seekTo(next)
}

function togglePlayback(): void {
  if (!isVideo.value)
    return
  if (!playing.value && duration.value > 0 && currentTime.value >= duration.value - frameDuration)
    seekAll(0)
  playing.value = !playing.value
}

function stepFrames(delta: number): void {
  if (!isVideo.value)
    return
  playing.value = false
  seekAll((Math.round(currentTime.value * PORTRAIT_PREVIEW_FPS) + delta) / PORTRAIT_PREVIEW_FPS)
}

function onStageTime(key: string, time: number, total: number): void {
  if (key !== masterKey.value)
    return
  currentTime.value = time
  if (Number.isFinite(total) && total > 0)
    duration.value = total
}

function onStageMeta(key: string, meta: PortraitMediaMeta): void {
  if (key === masterKey.value)
    state.setMediaMeta(meta)
}

function onStagePlayState(key: string, next: boolean): void {
  if (key === masterKey.value)
    playing.value = next
}

function onStageHover(stageMode: PortraitPlatformMode, verdict: PortraitPointVerdict | null): void {
  if (verdict)
    hover.value = { mode: stageMode, verdict }
  else if (hover.value?.mode === stageMode)
    hover.value = null
}

function selectMode(next: PortraitPlatformMode): void {
  mode.value = next
  layout.value = 'single'
}

function openFilePicker(): void {
  fileInput.value?.click()
}

function acceptFile(file: File | undefined): void {
  if (file)
    state.setLocalFile(file)
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  acceptFile(input.files?.[0])
  input.value = ''
}

function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

function onDragEnter(event: DragEvent): void {
  if (hasFiles(event))
    dragDepth.value++
}

function onDragLeave(event: DragEvent): void {
  if (hasFiles(event))
    dragDepth.value = Math.max(0, dragDepth.value - 1)
}

function onDrop(event: DragEvent): void {
  dragDepth.value = 0
  acceptFile(event.dataTransfer?.files?.[0])
}

function formatRecent(item: PortraitMediaItem): string {
  if (!item.mtimeMs)
    return formatPortraitBytes(item.size)
  const date = new Date(item.mtimeMs).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  return `${date} · ${formatPortraitBytes(item.size)}`
}

function isEditableTarget(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement))
    return false
  if (target.isContentEditable || target.closest('input, textarea, select, [role="slider"]'))
    return true
  return key === ' ' && Boolean(target.closest('button, a, [role="button"], [role="checkbox"], [role="tab"]'))
}

function onKeydown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target, event.key))
    return
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
  if (key === ' ') {
    if (!isVideo.value)
      return
    event.preventDefault()
    togglePlayback()
  }
  else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (!isVideo.value)
      return
    event.preventDefault()
    stepFrames((key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 10 : 1))
  }
  else if (key === 'o') {
    stress.safeOverlay = !stress.safeOverlay
  }
  else if (key === 'c') {
    layout.value = layout.value === 'compare' ? 'single' : 'compare'
  }
  else if (key === 'm') {
    muted.value = !muted.value
  }
}

watch(() => [props.initialSrc, props.initialLabel] as const, ([src, label]) => {
  if (src)
    state.applyQuerySource(src, label ?? '')
})

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  await state.refreshMedia()
  if (props.initialSrc)
    state.applyQuerySource(props.initialSrc, props.initialLabel ?? '')
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  stageHandles.clear()
})
</script>

<template>
  <div class="portrait-workbench">
    <header class="pw-command">
      <div class="pw-command-row">
        <div class="pw-title">
          <p class="utility-label">
            小云梦工坊 / 竖屏遮挡仿真
          </p>
          <h1>竖屏遮挡预览</h1>
        </div>

        <div class="pw-source-controls">
          <label class="pw-select-label">
            <span class="sr-only">选择 .studio 素材</span>
            <select v-model="selectedUrl" class="pw-select focus-ring" :disabled="mediaLoading && !mediaItems.length">
              <option value="" disabled>
                {{ mediaLoading ? '正在读取 .studio…' : '选择 .studio 素材' }}
              </option>
              <optgroup v-if="localMedia" label="本地文件">
                <option :value="localMedia.url">
                  {{ localMedia.label }}
                </option>
              </optgroup>
              <optgroup v-if="queryMedia && !mediaItems.includes(queryMedia)" label="链接指定">
                <option :value="queryMedia.url">
                  {{ queryMedia.label }}
                </option>
              </optgroup>
              <optgroup v-if="renderItems.length" label="成片渲染">
                <option v-for="item in renderItems" :key="item.url" :value="item.url">
                  {{ item.label }}
                </option>
              </optgroup>
              <optgroup v-if="qaItems.length" label="QA 静帧">
                <option v-for="item in qaItems" :key="item.url" :value="item.url">
                  {{ item.label }}
                </option>
              </optgroup>
            </select>
          </label>
          <Button size="icon" variant="outline" :disabled="mediaLoading" aria-label="刷新 .studio 素材" title="刷新 .studio 素材" @click="state.refreshMedia()">
            <RefreshCw :size="15" :class="{ 'pw-spin': mediaLoading }" />
          </Button>
          <Button size="sm" variant="outline" @click="openFilePicker">
            <Upload :size="14" />本地素材
          </Button>
          <Button
            size="sm"
            :variant="stress.safeOverlay ? 'default' : 'outline'"
            :aria-pressed="stress.safeOverlay"
            title="切换安全区叠加（O）"
            @click="stress.safeOverlay = !stress.safeOverlay"
          >
            <ScanLine :size="14" />安全线
            <kbd class="pw-kbd">O</kbd>
          </Button>
          <NuxtLink
            v-if="activeMedia && activeMedia.kind === 'video' && activeMedia.name.startsWith('.studio/')"
            :to="{ path: '/tools/video-qa', query: { video: activeMedia.name } }"
            class="ui-button ui-button--outline ui-button--sm focus-ring"
            title="对该视频运行 stillness 运动与硬切体检"
          >
            <Activity :size="14" />运动体检
          </NuxtLink>
          <input
            ref="fileInput"
            class="sr-only"
            type="file"
            accept="video/*,image/*"
            tabindex="-1"
            aria-hidden="true"
            @change="onFileChange"
          >
        </div>
      </div>

      <div class="pw-command-row">
        <div class="pw-segmented pw-mode-tabs" role="group" aria-label="平台视角">
          <button
            v-for="item in PORTRAIT_COMPARE_MODES"
            :key="item"
            type="button"
            class="focus-ring"
            :aria-pressed="layout === 'single' && mode === item"
            :title="PORTRAIT_PLATFORM_META[item].description"
            @click="selectMode(item)"
          >
            <span
              class="pw-platform-icon"
              :class="PLATFORM_ICON_CLASSES[PORTRAIT_PLATFORM_META[item].platform]"
              :style="{ color: PLATFORM_ICON_COLORS[PORTRAIT_PLATFORM_META[item].platform] }"
              aria-hidden="true"
            />
            {{ MODE_TAB_LABELS[item] }}
          </button>
        </div>

        <div class="pw-segmented" role="group" aria-label="视图模式">
          <button type="button" class="focus-ring" :aria-pressed="layout === 'single'" @click="layout = 'single'">
            <ScanSearch :size="14" />单机精查
          </button>
          <button type="button" class="focus-ring" :aria-pressed="layout === 'compare'" title="四屏对照（C）" @click="layout = 'compare'">
            <LayoutGrid :size="14" />四屏对照
          </button>
        </div>
      </div>

      <p v-if="mediaError" class="pw-alert" role="alert">
        <TriangleAlert :size="14" />
        <span>{{ mediaError }}</span>
        <Button size="sm" variant="ghost" @click="state.refreshMedia()">
          重试
        </Button>
      </p>
    </header>

    <div class="pw-body">
      <section class="pw-stage-column" aria-label="竖屏预览舞台">
        <div
          class="pw-canvas"
          :class="{ 'is-compare': layout === 'compare', 'is-dragging': dragActive }"
          @dragenter.prevent="onDragEnter"
          @dragover.prevent
          @dragleave="onDragLeave"
          @drop.prevent="onDrop"
        >
          <div v-if="layout === 'single'" class="pw-single">
            <PortraitPhoneStage
              :ref="(element: Element | ComponentPublicInstance | null) => bindStage('single', element)"
              :media="activeMedia"
              :mode="mode"
              :device="device"
              :stress="stress"
              :muted="muted"
              :playback-rate="playbackRate"
              :external-time="currentTime"
              :playing="playing"
              @hover-point="(verdict: PortraitPointVerdict | null) => onStageHover(mode, verdict)"
              @timeupdate="(time: number, total: number) => onStageTime('single', time, total)"
              @loadedmetadata="(meta: PortraitMediaMeta) => onStageMeta('single', meta)"
              @play-state-change="(next: boolean) => onStagePlayState('single', next)"
            />
          </div>

          <div v-else class="pw-compare">
            <article v-for="(item, index) in PORTRAIT_COMPARE_MODES" :key="item" class="pw-compare-card">
              <header>
                <span
                  class="pw-platform-icon"
                  :class="PLATFORM_ICON_CLASSES[PORTRAIT_PLATFORM_META[item].platform]"
                  :style="{ color: PLATFORM_ICON_COLORS[PORTRAIT_PLATFORM_META[item].platform] }"
                  aria-hidden="true"
                />
                <strong>{{ MODE_TAB_LABELS[item] }}</strong>
                <button type="button" class="pw-card-focus focus-ring" :aria-label="`单机精查 ${MODE_TAB_LABELS[item]}`" @click="selectMode(item)">
                  <ScanSearch :size="13" />
                </button>
              </header>
              <PortraitPhoneStage
                :ref="(element: Element | ComponentPublicInstance | null) => bindStage(item, element)"
                compact
                :media="activeMedia"
                :mode="item"
                :device="device"
                :stress="stress"
                :muted="index === 0 ? muted : true"
                :playback-rate="playbackRate"
                :external-time="currentTime"
                :playing="playing"
                @hover-point="(verdict: PortraitPointVerdict | null) => onStageHover(item, verdict)"
                @timeupdate="(time: number, total: number) => onStageTime(item, time, total)"
                @loadedmetadata="(meta: PortraitMediaMeta) => onStageMeta(item, meta)"
                @play-state-change="(next: boolean) => onStagePlayState(item, next)"
              />
            </article>
          </div>

          <p v-if="!activeMedia && !mediaLoading" class="pw-empty-hint">
            拖入 MP4 / WebM / MOV / PNG / JPG / WebP，或从 .studio 选择成片与 QA 静帧。
          </p>

          <div v-if="dragActive" class="pw-drop-overlay" aria-hidden="true">
            <Upload :size="22" />
            <strong>松开即可载入本地素材</strong>
            <span>仅在浏览器内预览，不会上传</span>
          </div>
        </div>

        <div class="pw-transport" :class="{ 'is-disabled': !isVideo }" role="group" aria-label="播放控制">
          <template v-if="isVideo">
            <div class="pw-transport-buttons">
              <Button size="icon" variant="ghost" aria-label="后退一帧（←）" title="后退一帧（←）" @click="stepFrames(-1)">
                <StepBack :size="15" />
              </Button>
              <Button size="icon" :aria-label="playing ? '暂停（Space）' : '播放（Space）'" :title="playing ? '暂停（Space）' : '播放（Space）'" @click="togglePlayback">
                <Pause v-if="playing" :size="15" />
                <Play v-else :size="15" />
              </Button>
              <Button size="icon" variant="ghost" aria-label="前进一帧（→）" title="前进一帧（→）" @click="stepFrames(1)">
                <StepForward :size="15" />
              </Button>
            </div>
            <output class="pw-timecode">{{ formatPortraitTimecode(currentTime) }}</output>
            <div class="pw-scrubber">
              <RecordingSlider v-model="scrubTime" label="播放进度" :min="0" :max="duration || 1" :step="frameDuration" />
            </div>
            <output class="pw-timecode is-total">{{ formatPortraitTimecode(duration) }}</output>
            <div class="pw-segmented pw-rates" role="group" aria-label="播放速度">
              <button
                v-for="rate in PORTRAIT_PLAYBACK_RATES"
                :key="rate"
                type="button"
                class="focus-ring"
                :aria-pressed="playbackRate === rate"
                @click="playbackRate = rate"
              >
                {{ rate }}×
              </button>
            </div>
            <Button size="icon" variant="ghost" :aria-label="muted ? '取消静音（M）' : '静音（M）'" :title="muted ? '取消静音（M）' : '静音（M）'" @click="muted = !muted">
              <VolumeX v-if="muted" :size="15" />
              <Volume2 v-else :size="15" />
            </Button>
          </template>
          <span v-else class="pw-transport-note">
            {{ activeMedia ? '当前为静帧素材，无需走带。' : '载入视频后可逐帧走带。' }}
          </span>
          <p class="pw-shortcuts">
            <Keyboard :size="13" />
            <span><kbd>Space</kbd> 播放 · <kbd>←</kbd>/<kbd>→</kbd> 逐帧 · <kbd>O</kbd> 安全线 · <kbd>C</kbd> 四屏对照 · <kbd>M</kbd> 静音</span>
          </p>
        </div>
      </section>

      <aside class="pw-inspector" aria-label="检查器">
        <section class="pw-panel">
          <h2><Film :size="14" />媒体源与规格</h2>
          <dl class="pw-specs">
            <div>
              <dt>文件</dt>
              <dd class="pw-filename" :title="activeMedia?.name">
                {{ activeMedia?.label ?? '—' }}
              </dd>
            </div>
            <div>
              <dt>来源</dt>
              <dd>{{ activeSourceLabel }}</dd>
            </div>
            <div>
              <dt>分辨率</dt>
              <dd class="pw-mono">
                {{ mediaMeta ? `${mediaMeta.width}×${mediaMeta.height}` : '—' }}
              </dd>
            </div>
            <div>
              <dt>画幅</dt>
              <dd>
                <Badge v-if="aspect" :variant="aspect.matches ? 'success' : 'warning'">
                  {{ aspect.matches ? '9:16' : `${aspect.label} · 非 9:16` }}
                </Badge>
                <span v-else>—</span>
              </dd>
            </div>
            <div>
              <dt>时长</dt>
              <dd class="pw-mono">
                {{ isVideo && duration ? formatPortraitTimecode(duration) : activeMedia?.kind === 'image' ? '静帧' : '—' }}
              </dd>
            </div>
            <div>
              <dt>大小</dt>
              <dd>{{ activeMedia ? formatPortraitBytes(activeMedia.size) : '—' }}</dd>
            </div>
          </dl>
          <Button class="pw-panel-action" size="sm" variant="outline" @click="openFilePicker">
            <Upload :size="14" />选择本地视频或图片
          </Button>
          <p class="pw-panel-label">
            最近 .studio 素材
          </p>
          <ul v-if="recentItems.length" class="pw-recent">
            <li v-for="item in recentItems" :key="item.url">
              <button type="button" class="focus-ring" :aria-pressed="selectedUrl === item.url" @click="state.selectMedia(item.url)">
                <Film v-if="item.kind === 'video'" :size="14" />
                <ImageIcon v-else :size="14" />
                <span class="pw-recent-text">
                  <strong>{{ item.label }}</strong>
                  <small>{{ CATEGORY_LABELS[item.category] }} · {{ formatRecent(item) }}</small>
                </span>
              </button>
            </li>
          </ul>
          <p v-else class="pw-muted">
            {{ mediaLoading ? '正在读取…' : '.studio 下暂无 renders 或 QA 素材。' }}
          </p>
        </section>

        <section class="pw-panel">
          <h2><MonitorSmartphone :size="14" />机型与画幅裁切</h2>
          <div class="pw-segmented pw-devices" role="group" aria-label="机型">
            <button
              v-for="preset in PORTRAIT_DEVICE_PRESETS"
              :key="preset.id"
              type="button"
              class="focus-ring"
              :aria-pressed="device === preset.id"
              :title="preset.label"
              @click="device = preset.id"
            >
              <strong>{{ DEVICE_SHORT_LABELS[preset.id] }}</strong>
              <small>{{ preset.ratioLabel }}</small>
            </button>
          </div>
          <div class="pw-crop">
            <div class="pw-crop-bar" aria-hidden="true">
              <span :style="{ width: `${devicePreset.cropPerSidePct}%` }" />
              <span :style="{ width: `${devicePreset.cropPerSidePct}%` }" />
            </div>
            <p>
              <strong>单边裁切 {{ devicePreset.cropPerSidePct.toFixed(1) }}%</strong>
              <span class="pw-mono">≈ {{ cropPixels }} px / {{ PORTRAIT_CANVAS.width }}</span>
            </p>
            <p class="pw-muted">
              {{ devicePreset.label }}{{ devicePreset.hasDynamicIsland ? ' · 灵动岛' : '' }}
            </p>
          </div>
        </section>

        <section class="pw-panel">
          <h2><FlaskConical :size="14" />极端遮挡压力测试</h2>
          <div class="pw-stress">
            <label v-for="option in STRESS_OPTIONS" :key="option.key" class="pw-stress-option">
              <Checkbox :model-value="stress[option.key]" @update:model-value="(value: boolean | 'indeterminate') => stress[option.key] = value === true" />
              <span>
                <strong>{{ option.label }}</strong>
                <small>{{ option.description }}</small>
              </span>
            </label>
          </div>
          <div class="pw-opacity">
            <span>壳体透明度</span>
            <RecordingSlider v-model="stress.chromeOpacity" label="平台壳体不透明度" :min="0" :max="100" :step="5" />
            <output class="pw-mono">{{ stress.chromeOpacity }}%</output>
          </div>
        </section>

        <section class="pw-panel">
          <h2><Crosshair :size="14" />实时坐标探针 <small class="pw-mono">{{ PORTRAIT_CANVAS.width }}×{{ PORTRAIT_CANVAS.height }}</small></h2>
          <div class="pw-probe" aria-live="polite">
            <template v-if="hover">
              <p class="pw-probe-coords pw-mono">
                ({{ Math.round(hover.verdict.x) }}, {{ Math.round(hover.verdict.y) }})
              </p>
              <Badge :variant="SEVERITY_BADGES[hover.verdict.severity]">
                {{ SEVERITY_LABELS[hover.verdict.severity] }} · {{ hover.verdict.severity }}
              </Badge>
              <p class="pw-probe-label">
                {{ hover.verdict.label }}
              </p>
              <p class="pw-muted">
                {{ MODE_TAB_LABELS[hover.mode] }}
              </p>
            </template>
            <p v-else class="pw-muted">
              将指针移入手机画面，读取母版坐标与遮挡判定。
            </p>
          </div>
          <ul class="pw-legend" aria-label="竖屏预览安全区">
            <li v-for="item in SAFE_ZONE_LEGEND" :key="item.label" :data-severity="item.severity">
              <span class="pw-legend-dot" aria-hidden="true" />
              <span>{{ item.label }}</span>
              <small class="pw-mono">{{ item.range }}</small>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.portrait-workbench {
  display: grid;
  width: min(1600px, 100%);
  margin: 0 auto;
  gap: var(--space-4, 16px);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.pw-command {
  display: grid;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.pw-command-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.pw-title h1 {
  margin: 4px 0 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ink);
}

.pw-title .utility-label {
  margin: 0;
  color: var(--ink-soft);
}

.pw-source-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pw-select {
  width: min(300px, 70vw);
  height: var(--control-height-sm);
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--input-background);
  color: var(--ink);
  font: inherit;
  font-size: var(--text-xs);
}

.pw-kbd,
.pw-shortcuts kbd {
  padding: 0 5px;
  border: 1px solid currentColor;
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 16px;
  opacity: 0.72;
}

.pw-segmented {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface);
}

.pw-segmented button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 28px;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-soft);
  cursor: pointer;
  font: inherit;
  font-size: var(--text-xs);
  white-space: nowrap;
  transition: background var(--motion-fast), color var(--motion-fast);
}

.pw-segmented button:hover {
  background: var(--control-hover);
  color: var(--ink);
}

.pw-segmented button[aria-pressed='true'] {
  background: rgb(var(--interactive-rgb) / 0.12);
  color: var(--interactive-strong);
  font-weight: 550;
}

.pw-platform-icon {
  display: block;
  flex: none;
  width: 14px;
  height: 14px;
}

.pw-alert {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 10px;
  border: 1px solid rgb(var(--warning-rgb) / 0.4);
  border-radius: var(--radius-control);
  background: rgb(var(--warning-rgb) / 0.08);
  color: var(--warning);
  font-size: var(--text-xs);
}

.pw-alert span {
  flex: 1;
}

.pw-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.pw-stage-column {
  display: grid;
  min-width: 0;
  gap: 12px;
}

.pw-canvas {
  position: relative;
  display: grid;
  min-height: 640px;
  padding: 28px 20px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background-color: var(--paper-deep);
  background-image: radial-gradient(circle, var(--line-strong) 1px, transparent 1.4px);
  background-size: 20px 20px;
}

.pw-canvas.is-compare {
  padding: 20px 16px;
}

.pw-single {
  /* Width drives the phone height (shell ~9:20.6); keep it above the sticky transport bar. */
  width: clamp(260px, calc((100dvh - 360px) * 9 / 20.6), 390px);
  max-width: 100%;
}

.pw-compare {
  display: grid;
  width: 100%;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  align-items: start;
}

.pw-compare-card {
  display: grid;
  min-width: 0;
  gap: 8px;
}

.pw-compare-card header {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: var(--text-xs);
  color: var(--ink);
}

.pw-compare-card strong {
  overflow: hidden;
  flex: 1;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pw-card-focus {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--ink-soft);
  cursor: pointer;
}

.pw-card-focus:hover {
  color: var(--interactive-strong);
}

.pw-empty-hint {
  margin: 16px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  text-align: center;
}

.pw-drop-overlay {
  position: absolute;
  z-index: 5;
  inset: 8px;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 6px;
  border: 2px dashed var(--interactive);
  border-radius: var(--radius-panel);
  background: rgb(var(--interactive-rgb) / 0.1);
  color: var(--interactive-strong);
  pointer-events: none;
  backdrop-filter: blur(2px);
}

.pw-drop-overlay span {
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.pw-transport {
  position: sticky;
  z-index: 4;
  bottom: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface-raised);
  box-shadow: var(--shadow-control);
}

.pw-transport-buttons {
  display: flex;
  gap: 4px;
}

.pw-timecode {
  min-width: 64px;
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.pw-timecode.is-total {
  color: var(--ink-soft);
}

.pw-scrubber {
  flex: 1 1 180px;
  min-width: 140px;
}

.pw-rates button {
  min-width: 40px;
  padding: 2px 6px;
  font-family: var(--font-mono);
}

.pw-transport-note {
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.pw-shortcuts {
  display: flex;
  flex-basis: 100%;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--ink-faint);
  font-size: 11px;
}

.pw-transport.is-disabled .pw-shortcuts {
  flex-basis: auto;
  margin-left: auto;
}

.pw-inspector {
  position: sticky;
  top: 64px;
  display: grid;
  min-width: 0;
  max-height: calc(100vh - 80px);
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  overflow: hidden auto;
  overscroll-behavior: contain;
}

.pw-panel {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--panel-background);
}

.pw-panel h2 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 600;
}

.pw-panel h2 small {
  margin-left: auto;
  color: var(--ink-faint);
  font-weight: 400;
}

.pw-specs {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  margin: 0;
}

.pw-specs > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 30px;
  border-bottom: 1px solid var(--line);
}

.pw-specs dt {
  flex: none;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.pw-specs dd {
  min-width: 0;
  margin: 0;
  color: var(--ink);
  font-size: var(--text-xs);
  text-align: right;
}

.pw-filename {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pw-mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.pw-panel-action {
  justify-self: stretch;
}

.pw-panel-label {
  margin: 4px 0 0;
  color: var(--ink-soft);
  font-size: 11px;
}

.pw-muted {
  margin: 0;
  color: var(--ink-faint);
  font-size: var(--text-xs);
  line-height: 1.6;
}

.pw-recent {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pw-recent button {
  display: flex;
  width: 100%;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-soft);
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.pw-recent button > svg {
  flex: none;
  margin-top: 2px;
}

.pw-recent button:hover {
  background: var(--control-hover);
}

.pw-recent button[aria-pressed='true'] {
  background: var(--selection-background);
  color: var(--interactive-strong);
}

.pw-recent-text {
  display: grid;
  min-width: 0;
}

.pw-recent-text strong {
  overflow: hidden;
  color: var(--ink);
  font-size: var(--text-xs);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pw-recent-text small {
  color: var(--ink-faint);
  font-size: 11px;
}

.pw-devices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.pw-devices button {
  flex-direction: column;
  gap: 0;
  padding: 6px 4px;
}

.pw-devices small {
  font-family: var(--font-mono);
  font-size: 11px;
  opacity: 0.8;
}

.pw-crop {
  display: grid;
  gap: 6px;
}

.pw-crop p {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 0;
  font-size: var(--text-xs);
}

.pw-crop-bar {
  position: relative;
  display: flex;
  height: 10px;
  justify-content: space-between;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 3px;
  background: rgb(var(--success-rgb) / 0.14);
}

.pw-crop-bar span {
  display: block;
  height: 100%;
  background: repeating-linear-gradient(135deg, rgb(var(--danger-rgb) / 0.55) 0 3px, transparent 3px 6px);
  transition: width var(--motion-fast);
}

.pw-stress {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}

.pw-stress-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  cursor: pointer;
}

.pw-stress-option > span {
  display: grid;
  min-width: 0;
}

.pw-stress-option strong {
  color: var(--ink);
  font-size: var(--text-xs);
  font-weight: 500;
}

.pw-stress-option small {
  color: var(--ink-faint);
  font-size: 11px;
}

.pw-opacity {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 40px;
  align-items: center;
  gap: 10px;
  padding-top: 4px;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.pw-opacity output {
  text-align: right;
}

.pw-probe {
  display: grid;
  min-height: 92px;
  align-content: start;
  justify-items: start;
  gap: 6px;
  padding: 10px;
  border-radius: var(--radius-control);
  background: var(--surface-muted);
}

.pw-probe-coords {
  margin: 0;
  color: var(--ink);
  font-size: 1.1rem;
  font-weight: 600;
}

.pw-probe-label {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-xs);
}

.pw-legend {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pw-legend li {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  color: var(--ink-soft);
  font-size: 11px;
}

.pw-legend small {
  color: var(--ink-faint);
  font-size: 10.5px;
}

.pw-legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--success);
}

.pw-legend li[data-severity='caution'] .pw-legend-dot {
  background: var(--warning);
}

.pw-legend li[data-severity='danger'] .pw-legend-dot {
  background: var(--danger);
}

.pw-spin {
  animation: pw-spin 0.9s linear infinite;
}

@keyframes pw-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1440px) {
  .pw-compare {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    max-width: 760px;
  }
}

@media (max-width: 1119px) {
  .pw-body {
    grid-template-columns: minmax(0, 1fr);
  }

  .pw-inspector {
    position: static;
    max-height: none;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    overflow: visible;
  }
}

@media (max-width: 640px) {
  .pw-canvas {
    min-height: 0;
    padding: 16px 10px;
  }

  .pw-compare {
    grid-template-columns: minmax(0, 1fr);
  }

  .pw-mode-tabs {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pw-spin {
    animation: none;
  }
}
</style>
