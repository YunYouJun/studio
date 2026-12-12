<script setup lang="ts">
import type { StudioToolEntry } from '#shared/studio-tools'
import { Check, Copy, CornerDownLeft, ExternalLink, Search, Wrench } from '@lucide/vue'
import { computed, navigateTo, nextTick, onMounted, onUnmounted, shallowRef, useRuntimeConfig, useTemplateRef, watch } from '#imports'
import {
  groupStudioToolsByStage,
  searchStudioTools,
  STUDIO_TOOL_KIND_LABELS,
} from '#shared/studio-tools'
import StudioToolIcon from './tools/StudioToolIcon.vue'
import { Badge } from './ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'

const open = defineModel<boolean>('open', { default: false })

const config = useRuntimeConfig()
const driveOrigin = computed(() => String(config.public.driveOrigin || ''))

const query = shallowRef('')
const activeIndex = shallowRef(0)
const copiedId = shallowRef('')
const searchInput = useTemplateRef<HTMLInputElement>('searchInput')

let copiedTimer: ReturnType<typeof setTimeout> | undefined

const matches = computed(() => searchStudioTools(query.value))
const groups = computed(() => groupStudioToolsByStage(matches.value))
const flatItems = computed(() => groups.value.flatMap(group => group.tools))

watch(open, async (isOpen) => {
  if (!isOpen)
    return
  query.value = ''
  activeIndex.value = 0
  await nextTick()
  searchInput.value?.focus()
})

watch(query, () => {
  activeIndex.value = 0
})

watch(flatItems, (items) => {
  if (!items.length) {
    activeIndex.value = 0
    return
  }
  if (activeIndex.value >= items.length)
    activeIndex.value = 0
})

function resolveExternalUrl(tool: StudioToolEntry): string {
  if (tool.externalKey === 'driveOrigin')
    return driveOrigin.value
  return tool.externalUrl ?? ''
}

function getFlatIndex(toolId: string): number {
  return flatItems.value.findIndex(item => item.id === toolId)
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

async function runTool(tool: StudioToolEntry): Promise<void> {
  if (tool.kind === 'builtin' && tool.route) {
    open.value = false
    await navigateTo(tool.route)
    return
  }
  if (tool.kind === 'external') {
    const url = resolveExternalUrl(tool)
    if (url && typeof window !== 'undefined')
      window.open(url, '_blank', 'noopener,noreferrer')
    open.value = false
    return
  }
  if (tool.kind === 'cli')
    await copyCommand(tool)
}

async function openToolsCenter(): Promise<void> {
  open.value = false
  await navigateTo('/tools')
}

function onDialogKeydown(event: KeyboardEvent): void {
  if (event.isComposing || event.target !== searchInput.value)
    return
  const total = flatItems.value.length
  if (!total)
    return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % total
  }
  else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + total) % total
  }
  else if (event.key === 'Enter') {
    const selected = flatItems.value[activeIndex.value]
    if (selected) {
      event.preventDefault()
      void runTool(selected)
    }
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    void nextTick(() => {
      document.querySelector('.palette-item.is-active')?.scrollIntoView({ block: 'nearest' })
    })
  }
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open.value = !open.value
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  if (copiedTimer)
    clearTimeout(copiedTimer)
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="palette-dialog" @keydown="onDialogKeydown">
      <DialogHeader class="sr-only">
        <DialogTitle>Studio 快速索引与工具命令面板</DialogTitle>
        <DialogDescription>搜索内置工作台、本机 CLI 命令或业界协作工具。</DialogDescription>
      </DialogHeader>

      <div class="palette-search">
        <Search :size="16" class="palette-search-icon" aria-hidden="true" />
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          class="palette-input"
          placeholder="搜索页面、CLI 命令或工具（如：竖屏、配音、stillness、sync）…"
          role="combobox"
          aria-controls="studio-tool-options"
          aria-expanded="true"
          :aria-activedescendant="flatItems[activeIndex] ? `studio-option-${flatItems[activeIndex]?.id}` : undefined"
          aria-label="搜索 Studio 工具"
        >
        <kbd class="palette-kbd">ESC</kbd>
      </div>

      <div id="studio-tool-options" class="palette-body" role="listbox" aria-label="工具匹配列表">
        <div v-if="!groups.length" class="palette-empty">
          <p>没有匹配「{{ query }}」的工具。</p>
          <button type="button" class="palette-link-btn focus-ring" @click="openToolsCenter">
            <Wrench :size="14" />
            打开全部工具台
          </button>
        </div>

        <section v-for="group in groups" :key="group.meta.id" class="palette-group">
          <p class="palette-group-label">
            {{ group.meta.label }}
          </p>
          <button
            v-for="tool in group.tools"
            :id="`studio-option-${tool.id}`"
            :key="tool.id"
            type="button"
            role="option"
            class="palette-item focus-ring"
            :class="{ 'is-active': getFlatIndex(tool.id) === activeIndex }"
            :aria-selected="getFlatIndex(tool.id) === activeIndex"
            @mousemove="activeIndex = getFlatIndex(tool.id)"
            @click="runTool(tool)"
          >
            <span class="palette-item-icon">
              <StudioToolIcon :name="tool.icon" :size="16" />
            </span>

            <span class="palette-item-copy">
              <span class="palette-item-head">
                <strong>{{ tool.title }}</strong>
                <Badge :variant="tool.kind === 'builtin' ? 'info' : tool.kind === 'cli' ? 'muted' : 'default'">
                  {{ STUDIO_TOOL_KIND_LABELS[tool.kind] }}
                </Badge>
              </span>
              <span class="palette-item-sub">{{ tool.command || tool.subtitle }}</span>
            </span>

            <span class="palette-item-action">
              <template v-if="tool.kind === 'cli'">
                <Check v-if="copiedId === tool.id" :size="14" class="is-copied" />
                <Copy v-else :size="14" />
                <span>{{ copiedId === tool.id ? '已复制' : '复制命令' }}</span>
              </template>
              <template v-else-if="tool.kind === 'external'">
                <ExternalLink :size="14" />
              </template>
              <template v-else>
                <CornerDownLeft :size="14" />
              </template>
            </span>
          </button>
        </section>
      </div>

      <footer class="palette-footer">
        <div class="palette-hints">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>↵</kbd> 打开 / 复制命令</span>
        </div>
        <button type="button" class="palette-link-btn focus-ring" @click="openToolsCenter">
          <Wrench :size="13" />
          进入工具台总览
        </button>
      </footer>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
:global(.ui-dialog-content.palette-dialog) {
  width: min(640px, calc(100vw - 24px));
  padding: 0;
  overflow: hidden;
  gap: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

:global(.palette-dialog .ui-dialog-close) {
  top: 8px;
  right: 10px;
}

.palette-search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 12px 54px 12px 14px;
  border-bottom: 1px solid var(--line);
}

.palette-search:focus-within {
  border-color: var(--interactive);
}

.palette-search-icon {
  flex: none;
  color: var(--ink-faint);
}

.palette-input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: var(--text-base);
  outline: none;
}

.palette-input::placeholder {
  color: var(--ink-soft);
}

.palette-kbd {
  flex: none;
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  color: var(--ink-faint);
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: 0.68rem;
}

.palette-body {
  max-height: min(60vh, 460px);
  overflow-y: auto;
  padding: 8px;
  background: var(--surface);
}

.palette-empty {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 28px 16px;
  color: var(--ink-soft);
  font-size: var(--text-sm);
}

.palette-empty p {
  margin: 0;
}

.palette-group + .palette-group {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.palette-group-label {
  margin: 0 0 4px;
  padding: 2px 8px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
  font-weight: 600;
}

.palette-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 80ms ease;
}

.palette-item.is-active,
.palette-item:hover {
  background: var(--selection-background);
}

.palette-item-icon {
  display: grid;
  width: 30px;
  height: 30px;
  flex: none;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  color: var(--ink-soft);
  background: var(--surface-subtle);
}

.palette-item.is-active .palette-item-icon {
  border-color: rgb(var(--interactive-rgb) / 0.35);
  color: var(--interactive-strong);
}

.palette-item-copy {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 2px;
}

.palette-item-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.palette-item-head strong {
  color: var(--ink);
  font-size: var(--text-sm);
  font-weight: 650;
}

.palette-item-sub {
  overflow: hidden;
  color: var(--ink-soft);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.palette-item-action {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.palette-item-action .is-copied {
  color: var(--success-strong);
}

.palette-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 10px 14px;
  border-top: 1px solid var(--line);
  background: var(--surface-subtle);
}

.palette-hints {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--ink-faint);
  font-size: var(--text-xs);
}

.palette-hints kbd {
  padding: 1px 5px;
  margin-right: 3px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface);
  font-family: var(--font-mono);
  font-size: 0.68rem;
}

.palette-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  color: var(--interactive-strong);
  background: var(--surface);
  font-size: var(--text-xs);
  font-weight: 600;
  cursor: pointer;
}

.palette-link-btn:hover {
  background: var(--control-hover);
}

@media (max-width: 380px) {
  .palette-hints {
    display: none;
  }

  .palette-footer {
    justify-content: flex-end;
  }
}
</style>
