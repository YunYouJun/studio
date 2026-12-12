<script setup lang="ts">
import type { StillnessReportSummary, StillnessWorkspaceSnapshot } from '#shared/local-tools'
import { Activity, ArrowLeft, CheckCircle2, Play, RefreshCw, Smartphone, TriangleAlert } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { NuxtLink } from '#components'
import { computed, onMounted, shallowRef, useTemplateRef, watch } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

const props = defineProps<{
  initialVideo?: string
}>()

const snapshot = shallowRef<StillnessWorkspaceSnapshot>({ reports: [], videos: [] })
const loading = shallowRef(false)
const running = shallowRef(false)
const errorMessage = shallowRef('')

const videoFilter = shallowRef('')
const filteredVideos = computed(() => {
  const terms = videoFilter.value.trim().toLowerCase().split(/\s+/)
  return snapshot.value.videos.filter(video => terms.every(term => video.name.toLowerCase().includes(term)))
})
const selectedVideoPath = shallowRef('')
const readingInput = shallowRef('')
const cutInput = shallowRef('')
const selectedReportId = shallowRef('')

const selectedVideo = computed(() => (
  snapshot.value.videos.find(item => item.name === selectedVideoPath.value) ?? null
))

const activeReport = computed<StillnessReportSummary | null>(() =>
  snapshot.value.reports.find(item => item.id === selectedReportId.value) ?? null,
)
const player = useTemplateRef<HTMLVideoElement>('player')
const stale = computed(() => !!activeReport.value && !!selectedVideo.value && selectedVideo.value.mtimeMs > activeReport.value.createdAtMs)
const portraitPreviewLink = computed(() => selectedVideo.value
  ? { path: '/portrait-preview', query: { src: selectedVideo.value.url } }
  : undefined)

function seek(seconds: number) {
  if (!player.value)
    return
  player.value.pause()
  player.value.currentTime = seconds
}

function selectVideo(name: string) {
  if (name !== selectedVideoPath.value) {
    readingInput.value = ''
    cutInput.value = ''
  }
  selectedVideoPath.value = name
  selectedReportId.value = name ? snapshot.value.reports.find(item => item.videoRelPath === name)?.id ?? '' : ''
}

function selectReport(report: StillnessReportSummary) {
  videoFilter.value = ''
  selectVideo(snapshot.value.videos.find(item => item.name === report.videoRelPath)?.name ?? '')
  selectedReportId.value = report.id
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function formatDate(ms: number): string {
  if (!ms)
    return '—'
  return new Date(ms).toLocaleString('zh-CN', { hour12: false })
}

async function refreshWorkspace(requested = selectedVideoPath.value): Promise<void> {
  videoFilter.value = ''
  loading.value = true
  errorMessage.value = ''
  try {
    snapshot.value = await $fetch<StillnessWorkspaceSnapshot>('/api/tools/stillness')
    const videos = snapshot.value.videos
    const hit = requested ? videos.find(item => item.name === requested || item.url === requested) : videos[0]
    selectVideo(hit?.name ?? '')
    if (requested && !hit)
      errorMessage.value = '没有找到指定的视频，请重新选择。'
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    loading.value = false
  }
}

async function runStillness(): Promise<void> {
  if (!selectedVideoPath.value)
    return
  running.value = true
  errorMessage.value = ''
  try {
    const report = await $fetch<StillnessReportSummary>('/api/tools/stillness/run', {
      body: {
        cut: cutInput.value.trim() || undefined,
        reading: readingInput.value.trim() || undefined,
        videoPath: selectedVideoPath.value,
      },
      method: 'POST',
    })
    snapshot.value = {
      ...snapshot.value,
      reports: [report, ...snapshot.value.reports.filter(item => item.id !== report.id)].slice(0, 30),
    }
    selectedReportId.value = report.id
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    running.value = false
  }
}

watch(videoFilter, () => {
  const videos = filteredVideos.value
  if (!loading.value && !videos.some(item => item.name === selectedVideoPath.value))
    selectVideo(videos[0]?.name ?? '')
}, { flush: 'sync' })

watch(() => props.initialVideo, () => {
  void refreshWorkspace(props.initialVideo ?? '')
})

onMounted(() => {
  void refreshWorkspace(props.initialVideo ?? '')
})
</script>

<template>
  <div class="page-stack qa-page">
    <header class="qa-header">
      <div>
        <div class="qa-breadcrumb">
          <NuxtLink to="/tools" class="qa-back-link focus-ring">
            <ArrowLeft :size="14" />
            返回工具台
          </NuxtLink>
          <span>/</span>
          <span>审片</span>
        </div>
        <h1>视频运动体检</h1>
        <p>
          用 FFmpeg 检查静止、构图停滞与硬切。点击报告里的时间点可回看原片。
        </p>
      </div>

      <div class="qa-header-actions">
        <NuxtLink v-if="portraitPreviewLink" :to="portraitPreviewLink" class="qa-handoff-btn focus-ring">
          <Smartphone :size="14" />
          <span>在竖屏预览检查遮挡</span>
        </NuxtLink>
        <Button size="sm" variant="outline" :disabled="loading || running" @click="refreshWorkspace()">
          <RefreshCw :size="14" :class="{ 'is-spin': loading }" />
          <span>刷新素材</span>
        </Button>
      </div>
    </header>

    <section class="qa-runner" aria-label="执行运动体检">
      <div class="qa-form-grid">
        <label class="qa-field">
          <span>筛选素材 · {{ filteredVideos.length }} / {{ snapshot.videos.length }}</span>
          <Input v-model="videoFilter" type="search" placeholder="项目名或文件名" :disabled="running || loading" />
        </label>
        <label class="qa-field qa-field-video">
          <span>本地成片</span>
          <select :value="selectedVideoPath" class="qa-select focus-ring" :disabled="!filteredVideos.length || running || loading" :title="selectedVideoPath" @change="selectVideo(($event.target as HTMLSelectElement).value)">
            <option value="" disabled>
              {{ loading ? '正在读取成片…' : filteredVideos.length ? '选择视频文件' : videoFilter ? '没有匹配的视频' : '未在 .studio/videos/**/renders/ 找到视频' }}
            </option>
            <option v-for="video in filteredVideos" :key="video.name" :value="video.name">
              {{ video.label }}
            </option>
          </select>
        </label>

        <label class="qa-field">
          <span>读字时间段（秒，可选）</span>
          <Input v-model="readingInput" placeholder="如 12.0:16.5,42:46" :disabled="running" />
        </label>

        <label class="qa-field">
          <span>已确认的章节切点（秒，可选）</span>
          <Input v-model="cutInput" placeholder="如 24.5,58.0" :disabled="running" />
        </label>
      </div>

      <div class="qa-runner-footer">
        <span class="qa-hint">
          <strong v-if="selectedVideo" class="qa-current-file">{{ selectedVideo.label }}</strong>
          读字时段不计入静止比例。只登记章节边界或已确认的断点。
        </span>
        <Button size="sm" :disabled="!selectedVideoPath || running || loading" @click="runStillness">
          <Play :size="14" />
          <span>{{ running ? '正在用 FFmpeg 分析…' : '运行运动体检' }}</span>
        </Button>
      </div>

      <div v-if="errorMessage" role="alert" class="qa-error">
        <TriangleAlert :size="15" aria-hidden="true" />
        <span>{{ errorMessage }}</span>
      </div>
    </section>

    <div class="qa-body">
      <aside class="qa-history" aria-label="历史体检报告">
        <div class="qa-section-head">
          <h2>体检记录</h2>
          <span>最近 {{ snapshot.reports.length }} 份</span>
        </div>

        <p v-if="!snapshot.reports.length" class="qa-empty">
          还没有体检记录。选择上方视频并点击「运行运动体检」。
        </p>

        <ul v-else class="qa-report-list">
          <li v-for="report in snapshot.reports" :key="report.id">
            <button
              type="button"
              class="qa-report-item focus-ring"
              :class="{ 'is-active': activeReport?.id === report.id }"
              :disabled="running || loading" @click="selectReport(report)"
            >
              <div class="qa-report-item-top">
                <strong>{{ report.videoLabel }}</strong>
                <Badge :variant="report.status === '通过' ? 'success' : 'danger'">
                  {{ report.status }}
                </Badge>
              </div>
              <span class="qa-report-meta">
                静止 {{ formatPct(report.ratio) }} · 硬切 {{ report.cuts.length }} 处 · {{ formatDate(report.createdAtMs) }}
              </span>
            </button>
          </li>
        </ul>
      </aside>

      <section class="qa-detail" aria-label="体检详情">
        <div v-if="!activeReport" class="qa-empty-detail">
          <Activity :size="28" aria-hidden="true" />
          <p>{{ loading ? '正在读取体检记录…' : '选择历史记录，或为当前成片运行体检。' }}</p>
        </div>

        <template v-else>
          <div class="qa-detail-head">
            <div>
              <div class="qa-detail-title">
                <h2>{{ activeReport.videoLabel }}</h2>
                <Badge :variant="activeReport.status === '通过' ? 'success' : 'danger'">
                  <CheckCircle2 v-if="activeReport.status === '通过'" :size="12" />
                  <TriangleAlert v-else :size="12" />
                  {{ activeReport.status }}
                </Badge>
              </div>
              <p class="qa-detail-sub">
                时长 {{ activeReport.duration.toFixed(2) }}s · 报告目录 <code>{{ activeReport.relDir }}</code>
              </p>
            </div>
          </div>

          <p v-if="stale || !selectedVideo" class="qa-callout is-danger">
            {{ stale ? '成片已更新，以下为旧版报告，请重新体检。' : '当前素材库中没有这份报告的原片，仅展示历史结果。' }}
          </p>
          <dl class="qa-metrics">
            <div>
              <dt>几乎不动占比</dt>
              <dd>{{ formatPct(activeReport.ratio) }}</dd>
            </div>
            <div>
              <dt>最长连续静止</dt>
              <dd>{{ activeReport.longestSec.toFixed(2) }}s</dd>
            </div>
            <div>
              <dt>构图 2s+ 未变</dt>
              <dd>{{ activeReport.composition ? formatPct(activeReport.composition.holdShare) : '—' }}</dd>
            </div>
            <div>
              <dt>一帧换场</dt>
              <dd>{{ activeReport.cuts.length }} 处</dd>
            </div>
          </dl>

          <div v-if="selectedVideo && !stale" class="qa-review">
            <video :key="activeReport.id" ref="player" :src="selectedVideo.url" controls playsinline preload="metadata" aria-label="回看成片" />
            <div class="qa-points">
              <strong>回看时间点</strong>
              <span v-if="!activeReport.cuts.length && !activeReport.stillRuns.length && !activeReport.composition?.holds.length">未发现连续半秒以上的静止、构图停滞或硬切。</span>
              <Button v-for="cut in activeReport.cuts" :key="cut.t" size="sm" variant="outline" @click="seek(cut.t)">
                {{ cut.t }}s · {{ cut.registered ? '已登记切点' : '硬切' }} · 保留 {{ cut.keptPct }}%
              </Button>
              <Button v-for="hold in activeReport.composition?.holds" :key="`hold${hold.start}`" size="sm" variant="outline" @click="seek(hold.start)">
                {{ hold.start }}–{{ hold.end }}s · 构图停滞
              </Button>
              <Button v-for="run in activeReport.stillRuns" :key="`still${run.start}`" size="sm" variant="outline" @click="seek(run.start)">
                {{ run.start }}–{{ run.end }}s · 静止
              </Button>
            </div>
          </div>

          <div v-if="activeReport.reasons.length" class="qa-callout is-danger">
            <strong>未通过原因</strong>
            <ul>
              <li v-for="reason in activeReport.reasons" :key="reason">
                {{ reason }}
              </li>
            </ul>
          </div>

          <div v-if="activeReport.review.length" class="qa-callout is-info">
            <strong>建议复核项</strong>
            <ul>
              <li v-for="item in activeReport.review" :key="item">
                {{ item }}
              </li>
            </ul>
          </div>

          <div v-if="activeReport.svgUrl || activeReport.pngUrl" class="qa-chart-card">
            <div class="qa-section-head">
              <h3>运动量条可视化</h3>
              <a :href="activeReport.svgUrl || activeReport.pngUrl" target="_blank" rel="noreferrer" class="qa-open-raw">
                新标签查看大图 ↗
              </a>
            </div>
            <a v-if="activeReport.pngUrl && activeReport.svgUrl" :href="activeReport.pngUrl" download="stillness.png" class="qa-open-raw">下载 PNG</a>
            <img
              :src="activeReport.svgUrl || activeReport.pngUrl"
              :alt="`${activeReport.videoLabel} 运动量条`"
              class="qa-chart-img"
            >
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.qa-page {
  width: min(1320px, 100%);
  margin: 0 auto;
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;
  display: grid;
  gap: 18px;
}

.qa-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.qa-breadcrumb {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.qa-back-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--interactive-strong);
  font-weight: 600;
}

.qa-header h1 {
  margin: 6px 0 4px;
  font-size: 1.45rem;
}

.qa-header p {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-sm);
}

.qa-header code,
.qa-field code,
.qa-detail-sub code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.qa-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.qa-handoff-btn {
  display: inline-flex;
  height: var(--control-height-sm);
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--interactive-strong);
  background: var(--surface);
  font-size: var(--text-xs);
  font-weight: 600;
}

.qa-handoff-btn:hover {
  background: var(--selection-background);
}

.qa-runner {
  display: grid;
  gap: 12px;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.qa-form-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(140px, 0.85fr) minmax(240px, 1.7fr) repeat(2, minmax(168px, 1fr));
}

.qa-field {
  display: grid;
  gap: 6px;
  font-size: var(--text-xs);
  color: var(--ink-soft);
}

.qa-select {
  height: var(--control-height);
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--ink);
  background: var(--input-background);
  font-size: var(--text-sm);
}

.qa-runner-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.qa-current-file {
  display: block;
  margin-bottom: 4px;
  color: var(--ink);
}

.qa-hint {
  min-width: 0;
  flex: 1 1 320px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.qa-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgb(var(--danger-rgb) / 0.4);
  border-radius: var(--radius-control);
  color: var(--danger);
  background: var(--surface-subtle);
  font-size: var(--text-xs);
}

.qa-body {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(260px, 320px) minmax(0, 1fr);
  align-items: start;
}

.qa-history,
.qa-detail {
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
  display: grid;
  gap: 14px;
}

.qa-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.qa-section-head h2,
.qa-section-head h3 {
  margin: 0;
  font-size: 0.94rem;
}

.qa-section-head span {
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.qa-report-list {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.qa-report-item {
  width: 100%;
  display: grid;
  gap: 5px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-subtle);
  text-align: left;
  cursor: pointer;
}

.qa-report-item.is-active {
  border-color: rgb(var(--interactive-rgb) / 0.55);
  background: var(--selection-background);
}

.qa-report-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--text-xs);
}

.qa-report-meta {
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: 0.7rem;
}

.qa-empty,
.qa-empty-detail {
  color: var(--ink-soft);
  font-size: var(--text-sm);
  margin: 0;
}

.qa-empty-detail {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 40px 16px;
  text-align: center;
}

.qa-detail-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.qa-detail-title h2 {
  margin: 0;
  font-size: 1.08rem;
}

.qa-detail-sub {
  margin: 6px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.qa-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 10px;
  margin: 0;
}

.qa-metrics > div {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-subtle);
}

.qa-metrics dt {
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.qa-metrics dd {
  margin: 6px 0 0;
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 1.2rem;
  font-weight: 700;
}

.qa-callout {
  padding: 12px 14px;
  border-radius: var(--radius-control);
  border: 1px solid var(--line);
  font-size: var(--text-xs);
}

.qa-callout.is-danger {
  border-color: rgb(var(--danger-rgb) / 0.35);
  color: var(--danger);
  background: var(--surface-subtle);
}

.qa-callout.is-info {
  border-color: rgb(var(--interactive-rgb) / 0.3);
  color: var(--ink);
  background: var(--selection-background);
}

.qa-callout ul {
  margin: 6px 0 0;
  padding-left: 18px;
  display: grid;
  gap: 4px;
}

.qa-chart-card {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface-subtle);
}

.qa-open-raw {
  color: var(--interactive-strong);
  font-size: var(--text-xs);
  font-weight: 600;
}

.qa-chart-img {
  width: 100%;
  height: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: #ffffff;
}

.is-spin {
  animation: qa-spin 0.9s linear infinite;
}

@keyframes qa-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 900px) {
  .qa-form-grid,
  .qa-body {
    grid-template-columns: minmax(0, 1fr);
  }
}

.qa-history, .qa-detail, .qa-field, .qa-select, .qa-report-item-top strong {
  min-width: 0;
  max-width: 100%;
}

.qa-detail, .qa-history, .qa-report-list {
  grid-template-columns: minmax(0, 1fr);
}

.qa-report-list {
  max-height: 62vh;
  overflow-y: auto;
}

.qa-review {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(200px, 1fr);
  gap: 12px;
}

.qa-review video {
  width: 100%;
  height: 230px;
  border-radius: var(--radius-control);
  background: var(--media-background);
}

.qa-points {
  display: grid;
  align-content: start;
  justify-items: start;
  gap: 8px;
  max-height: 230px;
  overflow-y: auto;
  font-size: var(--text-sm);
}

@media (max-width: 900px) {
  .qa-history { order: 1; }
  .qa-review { grid-template-columns: minmax(0, 1fr); }
  .qa-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
