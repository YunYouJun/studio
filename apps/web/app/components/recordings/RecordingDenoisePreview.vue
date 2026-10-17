<script setup lang="ts">
import type { RecordingPreview } from '../../../shared/recording-capture-types'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import { useRecordingDenoise } from '../../composables/useRecordingDenoise'

const props = defineProps<{ recording: RecordingPreview, disabled?: boolean }>()
const emit = defineEmits<{ pendingChange: [value: boolean] }>()
const { processing, error, result, generate } = useRecordingDenoise(() => props.recording)
const audio = useTemplateRef<HTMLAudioElement>('audio')
const busy = computed(() => !!props.disabled || processing.value)
watch(processing, value => emit('pendingChange', value), { immediate: true })
watch(busy, (value) => {
  if (value)
    audio.value?.pause()
}, { flush: 'sync' })
onBeforeUnmount(() => emit('pendingChange', false))

function preventBusyDownload(event: MouseEvent): void {
  if (busy.value)
    event.preventDefault()
}
</script>

<template>
  <section class="denoise-preview" aria-label="轻度降噪">
    <div class="denoise-heading">
      <YlfButton variant="soft" size="sm" :disabled="busy" @click="generate">
        {{ processing ? '正在本机降噪…' : result ? '重新生成轻度降噪版' : '生成轻度降噪版' }}
      </YlfButton>
      <span>轻度降噪，未做响度标准化。原音保留在上方。</span>
    </div>
    <p v-if="processing" class="denoise-help" role="status">
      正在本机处理并校验文件，请保留当前页。
    </p>
    <p v-if="error" class="denoise-error" role="alert">
      {{ error }} 原音仍可试听和下载。
    </p>
    <template v-if="result">
      <p class="denoise-label">
        轻度降噪版 · {{ (result.receipt.processed.durationMs / 1000).toFixed(1) }} 秒
      </p>
      <audio ref="audio" :src="result.audioUrl" :controls="!busy" preload="metadata" aria-label="试听轻度降噪版" />
      <div class="denoise-downloads">
        <YlfButton tag="a" :href="busy ? undefined : result.audioUrl" :download="result.receipt.processed.filename" :disabled="busy" variant="soft" size="sm" @click="preventBusyDownload">
          下载降噪 WAV
        </YlfButton>
        <YlfButton tag="a" :href="busy ? undefined : result.receiptUrl" :download="result.receiptFilename" :disabled="busy" variant="ghost" size="sm" @click="preventBusyDownload">
          下载处理记录
        </YlfButton>
      </div>
      <p class="denoise-help">
        降噪版仅保留在当前页，可重新生成。请听清人声是否自然，再决定使用哪一版。
      </p>
    </template>
  </section>
</template>

<style scoped>
.denoise-preview { padding-top: 12px; }
.denoise-heading, .denoise-downloads { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.denoise-heading > span, .denoise-help { color: var(--ylf-c-text-3); font-size: 12px; line-height: 1.7; }
.denoise-label { margin: 12px 0 8px; font-size: 12px; color: var(--ylf-c-text-2); }
.denoise-preview audio { display: block; width: 100%; height: 36px; margin-bottom: 10px; }
.denoise-help { margin: 8px 0 0; }
.denoise-error { color: var(--ylf-status-danger-text); font-size: 12px; line-height: 1.7; margin: 10px 0; }
</style>
