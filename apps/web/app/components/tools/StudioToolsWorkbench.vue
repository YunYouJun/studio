<script setup lang="ts">
import type { StudioToolEntry, StudioToolKind, StudioToolStage, StudioToolIcon as ToolIcon } from '#shared/studio-tools'
import { ArrowRight, Check, Copy, ExternalLink, Search, Terminal } from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, onUnmounted, shallowRef, useRuntimeConfig } from '#imports'
import {
  groupStudioToolsByStage,
  searchStudioTools,
  STUDIO_TOOL_KIND_LABELS,
  STUDIO_TOOL_STAGES,
  STUDIO_TOOLS,
} from '#shared/studio-tools'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import StudioDriveReleases from './StudioDriveReleases.vue'
import StudioSyncPanel from './StudioSyncPanel.vue'
import StudioToolIcon from './StudioToolIcon.vue'
import StudioViewfinder from './StudioViewfinder.vue'

const config = useRuntimeConfig()
const driveOrigin = computed(() => String(config.public.driveOrigin || ''))

const query = shallowRef('')
const stageFilter = shallowRef<StudioToolStage | 'all'>('all')
const kindFilter = shallowRef<StudioToolKind | 'all'>('all')
const copiedId = shallowRef('')

let copiedTimer: ReturnType<typeof setTimeout> | undefined

const filteredTools = computed(() => searchStudioTools(query.value, {
  kind: kindFilter.value,
  stage: stageFilter.value,
}))

const groupedTools = computed(() => groupStudioToolsByStage(filteredTools.value))

const preview = shallowRef<ToolIcon>()
const shortcuts = [
  ['voiceover-mlx', '试听候选，重跑单句'],
  ['video-stillness', '定位静帧和硬切'],
  ['portrait-preview', '检查抖音和小红书遮挡'],
  ['studio-sync', '比对本地文件，预演同步'],
].map(([id, hint]) => ({ ...STUDIO_TOOLS.find(tool => tool.id === id)!, hint }))

const STAGE_TABS: Array<{ id: StudioToolStage | 'all', label: string }> = [
  { id: 'all', label: '全部阶段' },
  ...STUDIO_TOOL_STAGES.map(stage => ({ id: stage.id, label: stage.label })),
]

const KIND_TABS: Array<{ id: StudioToolKind | 'all', label: string }> = [
  { id: 'all', label: '全部形态' },
  { id: 'builtin', label: STUDIO_TOOL_KIND_LABELS.builtin },
  { id: 'cli', label: STUDIO_TOOL_KIND_LABELS.cli },
  { id: 'external', label: STUDIO_TOOL_KIND_LABELS.external },
]

function resolveExternalUrl(tool: StudioToolEntry): string {
  if (tool.externalKey === 'driveOrigin')
    return driveOrigin.value
  return tool.externalUrl ?? ''
}

async function copyCommand(tool: StudioToolEntry): Promise<void> {
  if (!tool.command || typeof navigator === 'undefined' || !navigator.clipboard)
    return
  await navigator.clipboard.writeText(tool.command)
  copiedId.value = tool.id
  if (copiedTimer)
    clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedId.value = ''
  }, 1800)
}

function resetFilters(): void {
  query.value = ''
  stageFilter.value = 'all'
  kindFilter.value = 'all'
}

onUnmounted(() => {
  if (copiedTimer)
    clearTimeout(copiedTimer)
})
</script>

<template>
  <div class="page-stack tools-page">
    <header class="tools-hero">
      <div class="tools-sky">
        <StudioViewfinder :tool="preview" />
        <div class="tools-heading">
          <h1>创作工具台</h1>
          <span role="status">{{ filteredTools.length === STUDIO_TOOLS.length ? '共' : '找到' }} {{ filteredTools.length }} 项工具</span>
        </div>
        <div class="tools-search-wrap">
          <Search :size="17" class="tools-search-icon" aria-hidden="true" />
          <Input
            v-model="query"
            type="search"
            class="tools-search-input"
            placeholder="搜索工具、命令或平台…"
            aria-label="筛选 Studio 工具"
          />
        </div>
      </div>
      <nav class="tools-shortcuts" aria-label="常用工作台">
        <NuxtLink
          v-for="tool in shortcuts"
          :key="tool.id"
          :to="tool.route!"
          class="tools-quick-link focus-ring"
          @pointerenter="preview = tool.icon"
          @pointerleave="preview = undefined"
          @focus="preview = tool.icon"
          @blur="preview = undefined"
        >
          <StudioToolIcon :name="tool.icon" :size="21" />
          <span>{{ tool.title }}<small>{{ tool.hint }}</small></span>
          <ArrowRight :size="15" />
        </NuxtLink>
      </nav>
    </header>

    <section class="tools-controls" aria-label="筛选工具">
      <div class="tools-filter-row">
        <div class="filter-pills" role="group" aria-label="按创作阶段筛选">
          <button
            v-for="tab in STAGE_TABS"
            :key="tab.id"
            type="button"
            class="filter-pill focus-ring"
            :aria-pressed="stageFilter === tab.id"
            :class="{ 'is-active': stageFilter === tab.id }"
            @click="stageFilter = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="filter-pills" role="group" aria-label="按工具形态筛选">
          <button
            v-for="tab in KIND_TABS"
            :key="tab.id"
            type="button"
            class="filter-pill focus-ring"
            :aria-pressed="kindFilter === tab.id"
            :class="{ 'is-active': kindFilter === tab.id }"
            @click="kindFilter = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>
    </section>

    <section v-if="!groupedTools.length" class="tools-empty">
      <p>当前筛选条件下没有匹配的工具。</p>
      <Button variant="outline" size="sm" @click="resetFilters">
        重置筛选
      </Button>
    </section>

    <section
      v-for="group in groupedTools"
      :key="group.meta.id"
      class="tools-stage"
      :aria-labelledby="`stage-${group.meta.id}`"
    >
      <div class="stage-heading">
        <div>
          <h2 :id="`stage-${group.meta.id}`">
            {{ group.meta.label }}
          </h2>
          <p>{{ group.meta.description }}</p>
        </div>
        <span class="stage-count">{{ group.tools.length }} 项</span>
      </div>

      <div class="tools-grid">
        <article v-for="tool in group.tools" :key="tool.id" class="tool-card">
          <div class="tool-card-top">
            <span class="tool-icon-box">
              <StudioToolIcon :name="tool.icon" :size="18" />
            </span>
            <div class="tool-card-titles">
              <div class="tool-card-head">
                <h3>{{ tool.title }}</h3>
                <span class="tool-kind">{{ STUDIO_TOOL_KIND_LABELS[tool.kind] }}</span>
              </div>
              <p class="tool-subtitle">
                {{ tool.subtitle }}
              </p>
            </div>
          </div>

          <p v-if="query" class="tool-description">
            {{ tool.description }}
          </p>

          <p v-if="tool.reusesIndustryTool" class="tool-reuse">
            {{ tool.reusesIndustryTool }}
          </p>

          <div v-if="tool.command" class="tool-command-box">
            <Terminal :size="13" aria-hidden="true" />
            <code>{{ tool.command }}</code>
          </div>

          <div class="tool-card-actions">
            <NuxtLink
              v-if="tool.kind === 'builtin' && tool.route"
              :to="tool.route"
              class="tool-primary-link focus-ring"
              :aria-label="`打开${tool.title}`"
            >
              <span>打开</span>
              <ArrowRight :size="14" />
            </NuxtLink>

            <Button
              v-if="tool.command"
              variant="outline"
              size="sm"
              @click="copyCommand(tool)"
            >
              <Check v-if="copiedId === tool.id" :size="14" />
              <Copy v-else :size="14" />
              <span>{{ copiedId === tool.id ? '命令已复制' : (tool.kind === 'builtin' ? '复制 CLI' : '复制 CLI 命令') }}</span>
            </Button>

            <a
              v-else-if="tool.kind === 'external' && resolveExternalUrl(tool)"
              :href="resolveExternalUrl(tool)"
              target="_blank"
              rel="noreferrer"
              class="tool-primary-link is-secondary focus-ring"
            >
              <span>打开外部工具</span>
              <ExternalLink :size="14" />
            </a>
          </div>
        </article>
      </div>
    </section>

    <StudioDriveReleases />
    <StudioSyncPanel />
  </div>
</template>

<style scoped>
.tools-page {
  width: min(1320px, 100%);
  margin: 0 auto;
  grid-template-columns: minmax(0, 1fr);
  display: grid;
  gap: 20px;
}

.tools-hero {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.tools-sky {
  display: grid;
  position: relative;
  isolation: isolate;
  height: 160px;
  align-content: center;
  gap: 18px;
  padding-inline: clamp(20px, 3vw, 42px);
  border-radius: inherit;
  border-bottom-right-radius: 0;
  border-bottom-left-radius: 0;
  overflow: hidden;
  background:
    linear-gradient(to right, var(--surface-raised), transparent 68%),
    linear-gradient(to bottom, light-dark(#71bbff, #132956), light-dark(#dff3ff, #38649c));
}

.tools-heading {
  position: relative;
  display: flex;
  gap: 14px;
  align-items: baseline;
  color: var(--ink-soft);
  font-size: var(--text-sm);
}

.tools-heading h1 {
  margin: 0;
  color: var(--ink);
  font: 750 clamp(1.35rem, 2.4vw, 1.9rem)/1.2 var(--font-heading);
  letter-spacing: .025em;
}

.tools-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  width: min(44%, 480px);
}

.tools-search-icon {
  position: absolute;
  left: 14px;
  color: var(--interactive);
  pointer-events: none;
}

.tools-search-input {
  height: 42px;
  padding-left: 42px;
  border-color: color-mix(in srgb, var(--interactive) 25%, var(--surface));
  box-shadow: 0 3px 12px rgb(var(--interactive-rgb) / .08);
}

.tools-shortcuts {
  display: grid;
  gap: 1px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 10px;
  border-top: 1px solid var(--line);
}

.tools-quick-link {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 16px;
  font-size: var(--text-base);
  font-weight: 650;
  color: var(--interactive-strong);
  border-radius: var(--radius-control);
}

.tools-quick-link:is(:hover, :focus-visible) {
  background: var(--selection-background);
}

.tools-quick-link span { flex: 1; color: var(--ink); }
.tools-quick-link small { display: block; margin-top: 3px; font-weight: 400; font-size: var(--text-xs); color: var(--ink-soft); }
.tools-quick-link svg:last-child { color: var(--ink-faint); }

@media (max-width: 970px) {
  .tools-shortcuts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tools-sky { height: 140px; }
  .tools-quick-link { padding-inline: 10px; }
}

@media (max-width: 670px) {
  .tools-sky { height: 138px; padding: 0 14px 14px; align-content: end; gap: 14px; }
  .tools-sky .studio-sky {
    height: 100px;
    bottom: 42px;
    right: -42px;
    mask-image: linear-gradient(to right, transparent 35%, black 56%);
  }
  .tools-sky::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 62px;
    background: linear-gradient(transparent, var(--surface) 32%);
  }
  .tools-heading { align-items: start; flex-direction: column; gap: 3px; font-size: var(--text-xs); }
  .tools-search-wrap { z-index: 1; width: 100%; }
  .tools-search-input { height: 38px; }
  .tools-shortcuts { padding: 6px; }
  .tools-quick-link { padding: 10px 6px; gap: 6px; font-size: var(--text-sm); }
  .tools-quick-link small, .tools-quick-link svg:last-child { display: none; }
  .tools-quick-link svg:first-child { width: 17px; }
}

@media (max-width: 370px) {
  .tools-sky .studio-sky { height: 84px; bottom: 45px; }
}

.tools-filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-pill {
  height: var(--control-height-sm);
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--ink-soft);
  background: transparent;
  font-size: var(--text-xs);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 100ms ease, border-color 100ms ease, color 100ms ease;
}

.filter-pill:hover {
  background: var(--control-hover);
  color: var(--ink);
}

.filter-pill.is-active {
  border-color: rgb(var(--interactive-rgb) / 0.5);
  color: var(--interactive-strong);
  background: var(--selection-background);
}

.tools-empty {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: 36px 20px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-panel);
  color: var(--ink-soft);
  background: var(--surface);
}

.tools-empty p {
  margin: 0;
}

.tools-stage {
  display: grid;
  gap: 12px;
}

.stage-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}

.stage-heading h2 {
  margin: 0;
  font-size: 1.02rem;
}

.stage-heading p {
  margin: 4px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
}

.stage-count {
  flex: none;
  color: var(--ink-faint);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.tools-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 335px), 1fr));
}

.tool-card {
  min-width: 0;
  overflow-wrap: anywhere;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--surface);
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

.tool-card:hover {
  border-color: var(--line-strong);
  box-shadow: var(--shadow-control);
}

.tool-card-top {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}

.tool-icon-box {
  display: grid;
  width: 36px;
  height: 36px;
  flex: none;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  color: var(--interactive-strong);
  background: var(--surface-subtle);
}

.tool-card-titles {
  min-width: 0;
  flex: 1;
}

.tool-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tool-kind {
  flex-shrink: 0;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.tool-card-head h3 {
  margin: 0;
  font-size: 0.94rem;
  font-weight: 650;
}

.tool-subtitle {
  margin: 3px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-xs);
  line-height: 1.45;
}

.tool-description {
  margin: 0;
  color: var(--ink-soft);
  font-size: var(--text-sm);
  line-height: 1.55;
}

.tool-reuse {
  margin: 0;
  padding: 5px 8px;
  border-radius: var(--radius-sm);
  color: var(--ink-soft);
  background: var(--surface-subtle);
  font-size: var(--text-xs);
}

.tool-command-box {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  color: var(--ink);
  background: var(--paper-deep);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.tool-command-box code {
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.tool-card-actions {
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
}

.tool-primary-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--control-height-sm);
  color: var(--interactive-strong);
  font-size: var(--text-sm);
  font-weight: 600;
}

.tool-primary-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
