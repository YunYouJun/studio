<script setup lang="ts">
import type {
  VoiceoverBackend,
  VoiceoverCommand,
  VoiceoverProjectDetail,
  VoiceoverProjectsResponse,
  VoiceoverRunResult,
} from '#shared/voiceover-workbench'
import {
  ArrowLeft,
  CheckCircle2,
  FolderPlus,
  Play,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Terminal,
  TriangleAlert,
  Volume2,
} from '@lucide/vue'
import { $fetch } from 'ofetch'
import { NuxtLink } from '#components'
import { computed, onMounted, shallowRef, watch } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

const props = defineProps<{
  initialSpec?: string
}>()

const projectsState = shallowRef<VoiceoverProjectsResponse>({ projects: [], runnerAvailable: true })
const selectedSpecPath = shallowRef('')
const detail = shallowRef<VoiceoverProjectDetail | null>(null)
const backend = shallowRef<VoiceoverBackend>('breeze-mlx')
const newSlug = shallowRef('')
const audioRevision = shallowRef(0)

const loadingList = shallowRef(false)
const loadingDetail = shallowRef(false)
const creatingProject = shallowRef(false)
const runningAction = shallowRef('')
const errorMessage = shallowRef('')
const lastRun = shallowRef<VoiceoverRunResult | null>(null)

const isBusy = computed(() => Boolean(runningAction.value) || creatingProject.value || loadingList.value || loadingDetail.value)
const canRun = computed(() => !!detail.value && !isBusy.value && projectsState.value.runnerAvailable)
const gates = [
  { id: 'SEG-TAIL-CHECK', label: '分段尾音' },
  { id: 'TAIL-CHECK', label: '句尾余量' },
  { id: 'INTER-CLAUSE-CHECK', label: '分句停顿' },
]
const missingTails = computed(() => detail.value?.clips
  .filter(row => row.manifest && !row.manifest.hasSegmentTails)
  .map(row => row.spec.id) ?? [])
const violations = shallowRef<VoiceoverRunResult['violations']>()
const chosenCandidates = shallowRef<Record<string, string>>({})
let generation = 0

function gateStatus(id: string) {
  if (violations.value?.some(item => item.gate === id))
    return '未通过'
  if (id === 'SEG-TAIL-CHECK' && missingTails.value.length)
    return `${missingTails.value.length} 句缺数据`
  if (!violations.value)
    return '待核验'
  return violations.value.some(item => item.gate === 'FILE-CHECK' || item.gate === 'HASH-CHECK') ? '待核验' : '通过'
}

function resetResult() {
  lastRun.value = null
  violations.value = undefined
  chosenCandidates.value = {}
  audioRevision.value++
}

async function loadDetail(specPath: string, engine?: VoiceoverBackend) {
  const revision = ++generation
  resetResult()
  detail.value = null
  selectedSpecPath.value = specPath
  errorMessage.value = ''
  if (!specPath)
    return
  loadingDetail.value = true
  try {
    const next = await $fetch<VoiceoverProjectDetail>('/api/tools/voiceover/project', {
      query: { spec: specPath, backend: engine },
    })
    if (revision === generation) {
      detail.value = next
      backend.value = engine ?? (next.backend === 'mock' ? 'mock' : 'breeze-mlx')
    }
  }
  catch (error) {
    if (revision === generation)
      errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    if (revision === generation)
      loadingDetail.value = false
  }
}

async function loadProjects(preferredSpec = '', engine?: VoiceoverBackend) {
  loadingList.value = true
  errorMessage.value = ''
  try {
    projectsState.value = await $fetch<VoiceoverProjectsResponse>('/api/tools/voiceover/projects')
    const projects = projectsState.value.projects
    const target = preferredSpec || projects[0]?.specPath || ''
    if (target && !projects.some(item => item.specPath === target)) {
      await loadDetail('')
      errorMessage.value = '未找到指定脚本，请重新选择配音项目。'
      return
    }
    await loadDetail(target, engine)
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    loadingList.value = false
  }
}

async function createStarter() {
  const slug = newSlug.value.trim()
  if (!slug || isBusy.value)
    return
  creatingProject.value = true
  errorMessage.value = ''
  try {
    const created = await $fetch<VoiceoverProjectDetail>('/api/tools/voiceover/init', {
      body: { slug },
      method: 'POST',
    })
    newSlug.value = ''
    await loadProjects(created.specPath, 'mock')
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    creatingProject.value = false
  }
}

async function runCli(command: VoiceoverCommand, onlyIds?: string[]) {
  if (!canRun.value)
    return
  const revision = generation
  runningAction.value = onlyIds?.length ? `only:${onlyIds.join(',')}` : command
  errorMessage.value = ''
  lastRun.value = null
  if (command !== 'validate')
    violations.value = undefined
  try {
    const res = await $fetch<VoiceoverRunResult>('/api/tools/voiceover/run', {
      body: { backend: backend.value, command, onlyIds, specPath: selectedSpecPath.value },
      method: 'POST',
    })
    if (revision !== generation)
      return
    lastRun.value = res
    if (res.project)
      detail.value = res.project
    if (command === 'check')
      violations.value = res.violations
    if (command === 'build' && res.ok) {
      chosenCandidates.value = {}
      audioRevision.value++
      const state = projectsState.value
      projectsState.value = { ...state, projects: state.projects.map(item => item.specPath === selectedSpecPath.value ? { ...item, hasManifest: true } : item) }
    }
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    runningAction.value = ''
  }
}

watch(() => props.initialSpec, spec => void loadProjects(spec))
onMounted(() => void loadProjects(props.initialSpec))
</script>

<template>
  <div class="page-stack vo-page">
    <header class="vo-header">
      <div>
        <div class="vo-breadcrumb">
          <NuxtLink to="/tools" class="vo-back-link focus-ring">
            <ArrowLeft :size="14" />
            返回工具台
          </NuxtLink>
          <span>/</span>
          <span>配音</span>
        </div>
        <h1>本地配音台</h1>
        <p>
          选择脚本，检查台词，再合成配音并核验时间轴。可在同一句里试听不同的随机种子。
        </p>
      </div>

      <Button size="sm" variant="outline" :disabled="loadingList || isBusy" @click="loadProjects(selectedSpecPath, backend)">
        <RefreshCw :size="14" :class="{ 'is-spin': loadingList }" />
        <span>刷新项目</span>
      </Button>
    </header>

    <section class="vo-toolbar" aria-label="配音项目与命令控制">
      <div class="vo-toolbar-row">
        <label class="vo-select-wrap">
          <span>配音脚本</span>
          <select :value="selectedSpecPath" class="vo-select focus-ring" :disabled="!projectsState.projects.length || isBusy" @change="loadDetail(($event.target as HTMLSelectElement).value)">
            <option value="" disabled>
              {{ projectsState.projects.length ? '选择 script.json' : '暂无配音项目，可新建示例' }}
            </option>
            <option v-for="project in projectsState.projects" :key="project.specPath" :value="project.specPath">
              {{ project.label }}（{{ project.clipCount }} 句{{ project.hasManifest ? ' · 已构建' : '' }}）
            </option>
          </select>
        </label>

        <form class="vo-init-form" @submit.prevent="createStarter">
          <Input
            v-model="newSlug"
            placeholder="项目代号，如 demo-ep01"
            aria-label="新建示例配音项目代号"
            :disabled="isBusy"
          />
          <Button type="submit" size="sm" variant="outline" :disabled="!newSlug.trim() || isBusy || !projectsState.runnerAvailable">
            <FolderPlus :size="14" />
            <span>{{ creatingProject ? '创建中…' : '新建示例' }}</span>
          </Button>
        </form>
      </div>

      <div class="vo-toolbar-actions">
        <div class="vo-backend-switch" role="group" aria-label="选择推理后端">
          <button
            type="button"
            class="vo-pill focus-ring"
            :class="{ 'is-active': backend === 'breeze-mlx' }"
            :disabled="isBusy"
            :aria-pressed="backend === 'breeze-mlx'" @click="loadDetail(selectedSpecPath, 'breeze-mlx')"
          >
            Breeze-MLX 本机模型
          </button>
          <button
            type="button"
            class="vo-pill focus-ring"
            :class="{ 'is-active': backend === 'mock' }"
            :disabled="isBusy"
            :aria-pressed="backend === 'mock'" @click="loadDetail(selectedSpecPath, 'mock')"
          >
            Mock 零模型试跑
          </button>
        </div>

        <div class="vo-cmd-buttons">
          <Button size="sm" variant="outline" :disabled="!canRun" @click="runCli('validate')">
            <ShieldCheck :size="14" />
            <span>{{ runningAction === 'validate' ? '预检中…' : '静态预检' }}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            :disabled="!canRun || !detail?.hasManifest"
            @click="runCli('check')"
          >
            <CheckCircle2 :size="14" />
            <span>{{ runningAction === 'check' ? '核验中…' : '门禁核验' }}</span>
          </Button>

          <Button size="sm" :disabled="!canRun" @click="runCli('build')">
            <Play :size="14" />
            <span>{{ runningAction === 'build' ? '构建中…' : `全量构建 (${backend})` }}</span>
          </Button>
        </div>
      </div>

      <p class="vo-note">
        {{ backend === 'mock' ? 'Mock 使用合成测试音，适合检查流程。试跑结果与真实人声分开保存。' : 'Breeze-MLX 使用本机模型合成人声。网页构建保存在独立目录，原有 CLI 产物会保留。' }}
      </p>
      <p v-if="!projectsState.runnerAvailable" class="vo-alert is-danger">
        未找到 tools/voiceover/run.py，当前只能查看已有结果。
      </p>
      <div v-if="errorMessage" role="alert" class="vo-alert is-danger">
        <TriangleAlert :size="15" aria-hidden="true" />
        <span>{{ errorMessage }}</span>
      </div>
    </section>

    <section v-if="detail?.hasManifest" class="vo-outputs" aria-label="核验与导出">
      <div class="vo-gates" aria-live="polite">
        <Badge v-for="gate in gates" :key="gate.id" :variant="gateStatus(gate.id) === '通过' ? 'success' : gateStatus(gate.id) === '未通过' ? 'danger' : gateStatus(gate.id) === '待核验' ? 'muted' : 'warning'">
          {{ gate.label }} · {{ gateStatus(gate.id) }}
        </Badge>
      </div>
      <div class="vo-gates">
        <a v-if="detail.manifestUrl" :href="detail.manifestUrl" download="voice-manifest.json">导出时间轴 JSON</a>
        <a v-if="detail.srtUrl" :href="detail.srtUrl" download="voiceover.srt">下载 SRT 字幕</a>
      </div>
      <div v-if="missingTails.length" class="vo-repair">
        <p class="vo-note is-warning">
          {{ missingTails.join('、') }} 缺少分段尾音记录。核验仅覆盖已有数据。重新合成这些片段可能改变声音和时长。
        </p>
        <Button size="sm" variant="outline" :disabled="!canRun" @click="runCli('build', missingTails)">
          <RotateCw :size="13" />
          {{ runningAction === `only:${missingTails.join(',')}` ? '重跑中…' : `仅重跑缺记录的 ${missingTails.length} 个片段` }}
        </Button>
      </div>
      <p v-if="detail.stale" class="vo-note is-warning">
        脚本有更新或片段不齐，当前试听和核验针对上次的产物。请重新构建后再交付。
      </p>
      <code class="vo-mono-muted">{{ detail.manifestPath }}</code>
    </section>

    <section v-if="lastRun" class="vo-log-panel" role="status" aria-label="最近执行输出">
      <div class="vo-log-head">
        <div class="vo-log-title">
          <Terminal :size="14" aria-hidden="true" />
          <strong>{{ { build: '构建', check: '核验', validate: '预检' }[lastRun.command] }}</strong>
          <Badge v-if="lastRun.ok && lastRun.command === 'check' && missingTails.length" variant="warning">
            部分数据缺失
          </Badge>
          <Badge v-else :variant="lastRun.ok ? 'success' : 'danger'">
            {{ lastRun.ok ? '成功' : `失败 (exit ${lastRun.exitCode})` }}
          </Badge>
        </div>
        <span class="vo-mono-muted">{{ (lastRun.durationMs / 1000).toFixed(2) }}s</span>
      </div>
      <details :open="!lastRun.ok">
        <summary>查看执行日志</summary>
        <pre v-if="lastRun.stdout" class="vo-log-pre">{{ lastRun.stdout }}</pre>
        <pre v-if="lastRun.stderr" class="vo-log-pre is-err">{{ lastRun.stderr }}</pre>
      </details>
    </section>

    <p v-if="loadingList || loadingDetail" role="status" class="vo-note">
      正在读取配音工程…
    </p>
    <section v-else-if="!detail && !errorMessage" class="vo-empty">
      <Volume2 :size="28" aria-hidden="true" />
      <p>
        从 <code>.studio/voiceover/</code> 和 <code>.studio/videos/</code> 读取 JSON 脚本。输入项目代号新建示例，即可试跑。
      </p>
    </section>

    <template v-else-if="detail">
      <details class="vo-project-info">
        <summary>{{ detail.clips.length }} 句 · {{ detail.hasManifest ? `${detail.totalVoiceDuration?.toFixed(2) ?? '—'} 秒` : '尚未构建' }} · 查看脚本路径与声线</summary>
        <section class="vo-summary-bar" aria-label="配音项目概要">
          <div>
            <span class="vo-meta-label">脚本路径</span>
            <strong><code>{{ detail.specPath }}</code></strong>
          </div>
          <div>
            <span class="vo-meta-label">总片段 / 产物状态</span>
            <strong>{{ detail.clips.length }} 句 · {{ detail.hasManifest ? `已生成 (${detail.backend || 'unknown'})` : '尚未构建' }}</strong>
          </div>
          <div>
            <span class="vo-meta-label">总语音时长 / 均速</span>
            <strong>
              {{ detail.totalVoiceDuration !== undefined ? `${detail.totalVoiceDuration.toFixed(2)}s` : '—' }}
              /
              {{ detail.avgCharsPerSec !== undefined ? `${detail.avgCharsPerSec} 字/秒` : '—' }}
            </strong>
          </div>
          <div v-if="detail.voiceAnchor">
            <span class="vo-meta-label">声线锚点（Voice Anchor）</span>
            <p class="vo-anchor-text">
              {{ detail.voiceAnchor }}
            </p>
          </div>
        </section>
      </details>

      <section class="vo-clips" aria-label="分句配音列表">
        <article v-for="row in detail.clips" :key="row.spec.id" class="vo-clip-card">
          <div class="vo-clip-head">
            <div class="vo-clip-badges">
              <strong class="vo-clip-id">{{ row.spec.id }}</strong>
              <Badge v-if="row.spec.scene" variant="info">
                {{ row.spec.scene }}
              </Badge>
              <Badge v-if="row.spec.preset" variant="muted">
                {{ row.spec.preset }}
              </Badge>
              <span v-if="row.spec.seeds.length" class="vo-mono-muted">
                seeds: {{ row.spec.seeds.join(', ') }}
              </span>
            </div>

            <Button
              size="sm"
              variant="outline"
              :disabled="!canRun || !detail.hasManifest"
              @click="runCli('build', [row.spec.id])"
            >
              <RotateCw :size="13" :class="{ 'is-spin': runningAction === `only:${row.spec.id}` }" />
              <span>{{ runningAction === `only:${row.spec.id}` ? '重跑中…' : '仅重跑本句' }}</span>
            </Button>
          </div>

          <p class="vo-clip-text">
            {{ row.spec.ttsText }}
          </p>

          <p v-if="row.spec.instruct" class="vo-clip-instruct">
            导演指令：{{ row.spec.instruct }}
          </p>

          <div v-if="row.manifest" class="vo-clip-manifest">
            <div class="vo-manifest-meta">
              <Badge v-if="!row.manifest.hasSegmentTails" variant="warning">
                缺少分段尾音记录
              </Badge>
              <span>时长 {{ row.manifest.duration.toFixed(2) }}s</span>
              <span v-if="row.manifest.charPerSec !== undefined">{{ row.manifest.charPerSec }} 字/秒</span>
              <span>字幕 {{ row.manifest.cueCount }} 条</span>
              <span>口型帧 {{ row.manifest.lipFrameCount }}</span>
              <code v-if="row.manifest.sha256">sha256:{{ row.manifest.sha256.slice(0, 10) }}</code>
            </div>

            <template v-if="row.manifest.audioUrl">
              <div class="vo-gates">
                <select
                  v-if="row.manifest.candidates.length"
                  class="vo-select focus-ring"
                  :value="chosenCandidates[row.spec.id] || ''"
                  :aria-label="`${row.spec.id} 试听版本`"
                  @change="chosenCandidates = { ...chosenCandidates, [row.spec.id]: ($event.target as HTMLSelectElement).value }"
                >
                  <option value="">
                    完整配音 · 成品
                  </option>
                  <option v-for="take in row.manifest.candidates" :key="take.audioUrl" :value="take.audioUrl">
                    {{ `第 ${take.segment + 1} 段 · seed ${take.seed}${take.cushion ? ' · 补尾' : ''}${take.chosen ? ' · 已选用' : ''}` }}
                  </option>
                </select>
                <a :href="row.manifest.audioUrl" :download="`${row.spec.id}.wav`">下载本句 WAV</a>
              </div>
              <audio
                :key="`${row.spec.id}-${audioRevision}`"
                :src="chosenCandidates[row.spec.id] || row.manifest.audioUrl"
                controls
                preload="none"
                class="vo-audio-player"
              />
            </template>
            <p v-else class="vo-alert is-danger">
              找不到该句音频，请重新构建。
            </p>
          </div>
          <p v-else class="vo-unbuilt-hint">
            请先全量构建，再按需重跑单句。
          </p>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.vo-page {
  width: min(1320px, 100%);
  margin: 0 auto;
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;
  display: grid;
  gap: 14px;
}

.vo-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
}

.vo-breadcrumb {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.vo-back-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--interactive-strong);
  font-weight: 600;
}

.vo-header h1 {
  margin: 6px 0 4px;
  font-size: 1.45rem;
}

.vo-header p {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-sm);
}

.vo-header code,
.vo-toolbar code,
.vo-summary-bar code,
.vo-manifest-meta code,
.vo-empty code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.vo-toolbar {
  display: grid;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.vo-toolbar-row {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(260px, 1.3fr) minmax(260px, 1fr);
  align-items: end;
}

.vo-select-wrap {
  display: grid;
  gap: 6px;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.vo-select {
  height: var(--control-height);
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--ink);
  background: var(--input-background);
  font-size: var(--text-sm);
}

.vo-init-form button {
  flex: none;
  white-space: nowrap;
}

.vo-init-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.vo-toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.vo-backend-switch {
  display: inline-flex;
  gap: 6px;
}

.vo-pill {
  height: var(--control-height-sm);
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--ink-soft);
  background: var(--surface-subtle);
  font-size: var(--text-xs);
  font-weight: 600;
  cursor: pointer;
}

.vo-pill.is-active {
  border-color: rgb(var(--interactive-rgb) / 0.5);
  color: var(--interactive-strong);
  background: var(--selection-background);
}

.vo-cmd-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.vo-alert {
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

.vo-log-panel summary {
  cursor: pointer;
  color: var(--interactive-strong);
  font-size: var(--text-xs);
}

.vo-log-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.vo-log-panel details[open] {
  width: 100%;
}

.vo-log-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.vo-log-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: var(--text-xs);
}

.vo-log-pre {
  margin: 8px 0 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--paper-deep);
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  white-space: pre-wrap;
  max-height: 220px;
  overflow: auto;
}

.vo-log-pre.is-err {
  color: var(--danger);
}

.vo-empty {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 40px 20px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-panel);
  color: var(--ink-soft);
  background: var(--surface);
  text-align: center;
  font-size: var(--text-sm);
}

.vo-empty p {
  margin: 0;
  max-width: 560px;
  line-height: 1.6;
}

.vo-project-info summary {
  color: var(--ink-soft);
  font-size: var(--text-sm);
  cursor: pointer;
}

.vo-summary-bar {
  margin-top: 10px;
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
  font-size: var(--text-sm);
}

.vo-meta-label {
  display: block;
  margin-bottom: 4px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.vo-anchor-text {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  line-height: 1.5;
}

.vo-clips {
  display: grid;
  gap: 12px;
}

.vo-clip-card {
  display: grid;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.vo-clip-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.vo-clip-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.vo-clip-id {
  font-family: var(--font-mono);
  font-size: 0.92rem;
}

.vo-mono-muted {
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.vo-clip-text {
  margin: 0;
  color: var(--ink);
  font-size: var(--text-base);
  line-height: 1.65;
}

.vo-clip-instruct {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.vo-clip-manifest {
  display: grid;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}

.vo-manifest-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  color: var(--ink-soft);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.vo-audio-player {
  width: 100%;
  height: 36px;
}

.vo-unbuilt-hint {
  margin: 0;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.is-spin {
  animation: vo-spin 0.9s linear infinite;
}

@keyframes vo-spin {
  to {
    transform: rotate(360deg);
  }
}

.vo-toolbar, .vo-clips, .vo-clip-card, .vo-clip-manifest, .vo-log-panel, .vo-select-wrap {
  grid-template-columns: minmax(0, 1fr);
}

.vo-select, .vo-select-wrap, .vo-init-form, .vo-init-form input, .vo-audio-player {
  min-width: 0;
  max-width: 100%;
}

.vo-outputs, .vo-gates {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: var(--text-sm);
}

.vo-outputs {
  justify-content: space-between;
  background: var(--surface);
  padding: 14px 16px;
  border-radius: var(--radius-panel);
  border: 1px solid var(--line);
}

.vo-outputs code, .vo-outputs p { width: 100%; }

.vo-repair {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  width: 100%;
  align-items: center;
}

.vo-repair p {
  flex: 1 1 30rem;
  overflow-wrap: anywhere;
}

.vo-gates a {
  color: var(--interactive-strong);
  font-weight: 600;
}

.vo-note {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  line-height: 1.6;
}

.vo-note.is-warning { color: var(--warning); }
.vo-backend-switch { flex-wrap: wrap; }

@media (max-width: 820px) {
  .vo-toolbar-row { grid-template-columns: minmax(0, 1fr); }
}
</style>
