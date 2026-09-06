<script setup lang="ts">
import type { CampaignContentDocument } from '@yunyoujun/studio-core'
import { Check, Copy, Type } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import { extractAuthorBeats } from '../../utils/recording-script'
import { Button } from '../ui/button'
import RecordingScriptDetails from './RecordingScriptDetails.vue'

const props = defineProps<{ document: CampaignContentDocument, draft?: boolean }>()
const beats = computed(() => extractAuthorBeats(props.document.markdown))
const fontSize = shallowRef(28)
const message = shallowRef('')
async function copyText(): Promise<void> {
  try {
    await navigator.clipboard.writeText(beats.value.map(beat => beat.text).join('\n\n'))
    message.value = '已复制真人口播正文（不含标题与提示）'
  }
  catch {
    message.value = '无法访问剪贴板，请直接选中下方文字复制。'
  }
}
</script>

<template>
  <section class="recording-script" aria-label="真人录音提词">
    <header class="reader-toolbar">
      <div class="reader-heading">
        <span class="reader-eyebrow">真人旁白 · {{ beats.length }} 段</span><h2 class="reader-title">
          把这段故事，讲给大家听。
        </h2>
      </div>
      <Button v-if="beats.length" variant="outline" @click="copyText">
        <Copy :size="15" />复制正文
      </Button>
    </header>
    <template v-if="beats.length">
      <div class="reader-controls">
        <p class="reader-hint">
          只读正文，段落间自然停顿。
        </p><label class="reader-size"><Type :size="16" /><input v-model.number="fontSize" :style="{ '--range-progress': `${(fontSize - 20) / 24 * 100}%` }" :aria-valuetext="`${fontSize} 像素`" type="range" min="20" max="44" step="2" aria-label="提词字号"><output>{{ fontSize }}<span>px</span></output></label>
      </div>
      <p class="reader-feedback" role="status" aria-live="polite">
        {{ message }}
      </p>
      <div class="reader-body" :style="{ fontSize: `${fontSize}px` }">
        <article v-for="(beat, index) in beats" :key="beat.title" class="reader-beat">
          <span class="reader-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
          <div>
            <span class="reader-label">{{ beat.title.replace(/^Beat\s+\d+\s*[—–-]\s*/u, '').replace(/\s*[/／]\s*作者\s*$/u, '') }}</span>
            <p class="reader-text">
              {{ beat.text }}
            </p>
          </div>
        </article>
      </div>
      <div class="reader-end">
        <Check :size="17" /><span>你的部分读完了<span class="reader-end-note">留 3 秒安静，再结束录音。</span></span>
      </div>
    </template>
    <p v-else>
      没有识别到明确的作者段落，请核对完整脚本。可在脚本中使用「### 镜头名 / 作者」标注真人口播，避免误读其他角色台词。
    </p>
    <RecordingScriptDetails :document="props.document" :draft="props.draft" />
  </section>
</template>

<style scoped>
.recording-script { border: 1px solid var(--line); border-radius: 16px; background: var(--panel-background); overflow: hidden; }
.reader-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 18px; padding: 28px 32px 22px; }
.reader-eyebrow { font-size: 12px; color: var(--interactive); letter-spacing: .08em; }
.reader-title { margin: 10px 0 0; font-family: 'Songti SC', serif; font-size: clamp(21px, 3vw, 28px); font-weight: 550; }
.reader-controls { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 32px; background: rgb(var(--interactive-rgb) / .045); border-block: 1px solid var(--line); }
.reader-size { display: flex; align-items: center; gap: 12px; color: var(--ink-soft); font-size: 12px; }
.reader-size { padding: 4px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel-background); }
.reader-size input { appearance: none; width: 120px; height: 32px; margin: 0; background: transparent; cursor: pointer; touch-action: pan-y; }
.reader-size input::-webkit-slider-runnable-track { height: 4px; border-radius: 99px; background: linear-gradient(to right, var(--interactive) var(--range-progress), var(--line) var(--range-progress)); }
.reader-size input::-moz-range-track { height: 4px; border-radius: 99px; background: var(--line); }
.reader-size input::-moz-range-progress { height: 4px; border-radius: 99px; background: var(--interactive); }
.reader-size input::-webkit-slider-thumb { appearance: none; width: 16px; height: 16px; margin-top: -6px; border: 3px solid var(--panel-background); border-radius: 50%; background: var(--interactive); box-shadow: 0 0 0 1px rgb(var(--interactive-rgb) / .35), 0 2px 4px rgb(0 0 0 / .12); }
.reader-size input::-moz-range-thumb { box-sizing: border-box; width: 16px; height: 16px; border: 3px solid var(--panel-background); border-radius: 50%; background: var(--interactive); box-shadow: 0 0 0 1px rgb(var(--interactive-rgb) / .35), 0 2px 4px rgb(0 0 0 / .12); }
.reader-size input:focus-visible { outline: 2px solid var(--interactive); outline-offset: 3px; border-radius: 6px; }
.reader-size output { display: flex; align-items: baseline; gap: 3px; min-width: 38px; color: var(--ink); font-variant-numeric: tabular-nums; font-weight: 550; }
.reader-size output span { color: var(--ink-soft); font-size: 10px; font-weight: 400; }
.reader-hint, .reader-label { color: var(--ink-soft); font-size: 12px; line-height: 1.8; margin: 0; }
.reader-feedback { min-height: 20px; margin: 8px 32px 0; font-size: 12px; color: var(--interactive); }
.reader-body { max-width: 30em; margin: 18px auto 0; padding: 0 36px; line-height: 1.85; }
.reader-beat { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 20px; margin-bottom: 36px; }
.reader-number { font: 12px/1.8 'SFMono-Regular', monospace; color: var(--interactive); padding-top: 7px; }
.reader-text { margin: 8px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font-weight: 450; }
.reader-end { display: flex; align-items: flex-start; justify-content: center; gap: 10px; color: var(--interactive); margin: 12px 24px 32px; font-size: 13px; }
.reader-end-note { display: block; color: var(--ink-soft); font-size: 12px; margin-top: 6px; }
@media (max-width: 600px) { .reader-toolbar { padding: 22px 20px; } .reader-controls { padding: 12px 20px; flex-wrap: wrap; } .reader-body { padding: 0 20px; } .reader-beat { grid-template-columns: 22px minmax(0, 1fr); gap: 10px; } }
</style>
