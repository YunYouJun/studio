<script setup lang="ts">
import type { CompositionWindow } from '../types'
import { useTemplateRef, watch } from 'vue'
import { COMPOSITION_ID } from '../../src/constants'

const props = defineProps<{ source: string, renderVersion: number, closeup: boolean, ready: boolean }>()
const emit = defineEmits<{ ready: [] }>()
const frame = useTemplateRef<HTMLIFrameElement>('frame')

function seek(position: number): void {
  const timeline = (frame.value?.contentWindow as CompositionWindow | null)?.__timelines?.[COMPOSITION_ID]
  timeline?.pause(Math.min(position, timeline.duration()))
}

function zoom(closeup: boolean): void {
  frame.value?.contentDocument?.querySelector('#scene')?.setAttribute('viewBox', closeup ? '1300 345 340 285' : '0 0 1920 1080')
}

function loaded(): void {
  if ((frame.value?.contentWindow as CompositionWindow | null)?.__timelines?.[COMPOSITION_ID])
    emit('ready')
}

watch(() => props.closeup, zoom)
defineExpose({ seek, zoom })
</script>

<template>
  <div class="stage" :aria-busy="!ready">
    <iframe :key="renderVersion" ref="frame" :srcdoc="source || undefined" title="小云静态与动作对照" @load="loaded" />
    <div v-if="!ready" class="loading" role="status">
      正在载入预览…
    </div>
    <div v-if="!closeup" class="labels" aria-hidden="true">
      <span>静态原貌</span>
      <span>动作预览</span>
    </div>
    <span v-else class="closeup-label">面部特写</span>
  </div>
</template>

<style scoped>
.stage { position: relative; aspect-ratio: 16 / 9; overflow: hidden; background: var(--ylf-c-surface); border-bottom: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius-lg) var(--ylf-radius-lg) 0 0; }
iframe { display: block; width: 100%; height: 100%; border: 0; }
.labels { position: absolute; bottom: 15px; left: 0; right: 0; display: grid; grid-template-columns: 1fr 1fr; justify-items: center; font-size: 12px; pointer-events: none; }
.closeup-label { position: absolute; top: 16px; left: 20px; font-size: 12px; }
.labels span, .closeup-label {
  padding: 3px 10px;
  border-radius: var(--ylf-radius-pill);
  color: var(--ylf-glass-hud-text);
  background: var(--ylf-glass-hud-bg);
  -webkit-backdrop-filter: var(--ylf-glass-hud-blur);
  backdrop-filter: var(--ylf-glass-hud-blur);
  pointer-events: none;
}
.loading { position: absolute; inset: 0; display: grid; place-content: center; font-size: 14px; color: var(--ylf-c-text-3); background: var(--ylf-c-surface); }
@media (max-width: 600px) { .labels { bottom: 6px; font-size: 11px; } }
</style>
