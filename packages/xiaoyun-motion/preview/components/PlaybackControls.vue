<script setup lang="ts">
import { Pause, Play, RotateCcw } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfSelect from '@yunlefun/vue/components/YlfSelect.vue'
import { PREVIEW_SPEEDS } from '../constants'
import MotionSlider from './MotionSlider.vue'

defineProps<{ position: number, duration: number, playing: boolean, disabled: boolean }>()
const emit = defineEmits<{ play: [], restart: [], seek: [value: number] }>()
const speed = defineModel<string>('speed', { required: true })

function inputTime(event: Event): void {
  const input = event.target as HTMLInputElement
  if (input.value !== '')
    emit('seek', input.valueAsNumber)
}
</script>

<template>
  <div class="transport">
    <div class="buttons">
      <YlfButton :disabled="disabled" size="sm" @click="emit('play')">
        <template #icon>
          <Pause v-if="playing" :size="15" aria-hidden="true" /><Play v-else :size="15" aria-hidden="true" />
        </template>
        {{ playing ? '暂停' : '播放' }}
      </YlfButton>
      <YlfButton variant="ghost" size="sm" :disabled="disabled" aria-label="从头播放" title="从头播放" @click="emit('restart')">
        <template #icon>
          <RotateCcw :size="16" aria-hidden="true" />
        </template>
      </YlfButton>
    </div>
    <div class="progress">
      <MotionSlider :model-value="[position]" :min="0" :max="duration" :step="0.001" :disabled="disabled" label="预览进度" @update:model-value="emit('seek', $event[0])" />
      <output class="time">{{ position.toFixed(2) }} <span>/ {{ duration.toFixed(2) }} s</span></output>
    </div>
    <div class="observation">
      <input class="field-input time-input" type="number" :value="position.toFixed(3)" :min="0" :max="duration" step="0.001" :disabled="disabled" aria-label="定位时间" @input="inputTime">
      <YlfSelect v-model="speed" :options="PREVIEW_SPEEDS" size="sm" aria-label="预览播放速度" :disabled="disabled" />
    </div>
  </div>
</template>

<style scoped>
.transport { display: flex; align-items: center; gap: 24px; }
.buttons, .observation { display: flex; align-items: center; gap: 8px; }
.progress { min-width: 100px; flex: 1; display: flex; align-items: center; gap: 20px; }
.time { white-space: nowrap; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--ylf-c-text); min-width: 100px; }
.time span { color: var(--ylf-c-text-3); }
.time-input { width: 78px; height: 34px; padding: 5px 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
@media (max-width: 760px) { .transport { flex-wrap: wrap; gap: 16px; } .progress { order: 3; flex-basis: 100%; } .observation { margin-left: auto; } }
</style>
