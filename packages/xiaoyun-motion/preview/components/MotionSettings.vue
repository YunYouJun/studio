<script setup lang="ts">
import type { XiaoyunMotion } from '../../src/types'
import type { MotionTuning } from '../types'
import { Download, Play } from '@lucide/vue'
import YlfAccordion from '@yunlefun/vue/components/YlfAccordion.vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfSelect from '@yunlefun/vue/components/YlfSelect.vue'
import { computed, ref, watch } from 'vue'
import { EASINGS } from '../../src/constants'
import { SWAY_EASINGS } from '../constants'
import MotionSlider from './MotionSlider.vue'

const props = defineProps<{ motion: XiaoyunMotion, disabled: boolean }>()
const emit = defineEmits<{ tune: [change: MotionTuning], apply: [], download: [] }>()
const json = defineModel<string>('json', { required: true })
const intensity = ref([props.motion.sway.intensity])
const speed = ref([props.motion.speed])
const easings = computed(() => SWAY_EASINGS.some(option => option.value === props.motion.sway.ease) ? SWAY_EASINGS : [...SWAY_EASINGS, { label: props.motion.sway.ease, value: props.motion.sway.ease }])

watch(() => props.motion, (motion) => {
  intensity.value = [motion.sway.intensity]
  speed.value = [motion.speed]
})

function changeEase(value: string | undefined): void {
  if (value && EASINGS.includes(value as XiaoyunMotion['sway']['ease']))
    emit('tune', { ease: value as XiaoyunMotion['sway']['ease'] })
}
</script>

<template>
  <YlfAccordion :items="[{ value: 'tuning', title: '微调动作' }, { value: 'json', title: '动作 JSON' }]" type="multiple">
    <template #tuning>
      <p class="hint">
        调整后先看效果，满意后保存。
      </p>
      <div class="tuning">
        <div class="control">
          <span id="intensity-label" class="control-label">动作幅度 <output>{{ intensity[0].toFixed(2) }} ×</output></span>
          <MotionSlider v-model="intensity" :min="0" :max="1.5" :step="0.05" :disabled="disabled" label="动作幅度" @value-commit="emit('tune', { intensity: $event[0] })" />
        </div>
        <div class="control">
          <span id="speed-label" class="control-label">动作速度 <output>{{ speed[0].toFixed(2) }} ×</output></span>
          <MotionSlider v-model="speed" :min="0.25" :max="2" :step="0.05" :disabled="disabled" label="动作速度" @value-commit="emit('tune', { speed: $event[0] })" />
        </div>
        <div class="control">
          <label for="sway-ease" class="control-label">晃动曲线</label>
          <YlfSelect id="sway-ease" :model-value="motion.sway.ease" :options="easings" :disabled="disabled" size="sm" @update:model-value="changeEase" />
        </div>
      </div>
    </template>
    <template #json>
      <p class="hint">
        口型为静音演示。修改 JSON 后可先预览，再保存。
      </p>
      <textarea v-model="json" class="field-input json-editor" aria-label="动作 JSON" spellcheck="false" :disabled="disabled" />
      <div class="json-actions">
        <YlfButton size="sm" variant="soft" :disabled="disabled" @click="emit('apply')">
          <template #icon>
            <Play :size="14" aria-hidden="true" />
          </template>
          预览 JSON
        </YlfButton>
        <YlfButton size="sm" variant="ghost" :disabled="disabled" @click="emit('download')">
          <template #icon>
            <Download :size="14" aria-hidden="true" />
          </template>
          下载动作 JSON
        </YlfButton>
      </div>
    </template>
  </YlfAccordion>
</template>

<style scoped>
.hint { margin: 0 0 20px; font-size: 13px; color: var(--ylf-c-text-3); }
.tuning { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 32px; margin: 4px 0 8px; }
.control { display: flex; flex-direction: column; justify-content: space-between; gap: 12px; }
.control-label { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--ylf-c-text-2); }
output { font-variant-numeric: tabular-nums; color: var(--ylf-c-text-3); }
.json-editor { display: block; width: 100%; min-height: 280px; padding: 16px; resize: vertical; font: 12px/1.7 var(--ylf-font-mono); }
.json-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
@media (max-width: 600px) { .tuning { grid-template-columns: 1fr; gap: 24px; } }
</style>
