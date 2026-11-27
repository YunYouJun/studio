<script setup lang="ts">
import type { DirectorBeats, StillMotionDirector } from '../../src/types'
import { Download, Play } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'

defineProps<{ disabled: boolean }>()

const emit = defineEmits<{ applyJson: [], download: [] }>()
const director = defineModel<StillMotionDirector>('director', { required: true })
const rawJson = defineModel<string>('rawJson', { required: true })

const BEAT_FIELDS: ReadonlyArray<{ key: keyof DirectorBeats, label: string, step: number }> = [
  { key: 'bpm', label: 'BPM', step: 1 },
  { key: 'duration', label: '总时长 (s)', step: 0.1 },
  { key: 'shot1End', label: 'Shot 2 荷兰角切点 (s)', step: 0.01 },
  { key: 'shot2End', label: 'Shot 3 Drop 前蓄力 (s)', step: 0.01 },
  { key: 'drop1', label: 'Shot 4 Drop 1 唤醒 (s)', step: 0.01 },
  { key: 'orbitStart', label: 'Shot 5 3D 环绕切点 (s)', step: 0.01 },
  { key: 'drop2', label: 'Shot 6 Drop 2 变焦 (s)', step: 0.01 },
  { key: 'heroSettle', label: 'Shot 7 英雄定格 (s)', step: 0.01 },
]

function updateBeat(key: keyof DirectorBeats, event: Event) {
  const num = (event.target as HTMLInputElement).valueAsNumber
  if (Number.isFinite(num)) {
    director.value = {
      ...director.value,
      beats: { ...director.value.beats, [key]: num },
    }
  }
}
</script>

<template>
  <div class="beats-panel">
    <div class="beats-grid">
      <label v-for="item in BEAT_FIELDS" :key="item.key" class="beat-field">
        <span>{{ item.label }}</span>
        <input
          class="field-input num"
          type="number"
          :step="item.step"
          :value="director.beats[item.key]"
          :disabled="disabled"
          @change="updateBeat(item.key, $event)"
        >
      </label>
    </div>

    <div class="json-wrap">
      <label for="director-raw" class="json-label">director.json（支持手改或 Codex 并行写入冲突检测）</label>
      <textarea
        id="director-raw"
        v-model="rawJson"
        class="field-input json-editor"
        spellcheck="false"
        :disabled="disabled"
      />
      <div class="json-actions">
        <YlfButton size="sm" variant="soft" :disabled="disabled" @click="emit('applyJson')">
          <template #icon>
            <Play :size="14" aria-hidden="true" />
          </template>
          预览 JSON
        </YlfButton>
        <YlfButton size="sm" variant="ghost" :disabled="disabled" @click="emit('download')">
          <template #icon>
            <Download :size="14" aria-hidden="true" />
          </template>
          导出 JSON
        </YlfButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.beats-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.beats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 14px;
}
.beat-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ylf-c-text-2);
}
.num {
  font-variant-numeric: tabular-nums;
}
.json-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.json-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ylf-c-text-2);
}
.json-editor {
  min-height: 210px;
  resize: vertical;
  font: 12px/1.6 var(--ylf-font-mono);
}
.json-actions {
  display: flex;
  gap: 8px;
}
</style>
