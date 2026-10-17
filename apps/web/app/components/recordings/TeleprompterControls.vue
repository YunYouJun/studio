<script setup lang="ts">
import type { TeleprompterPreferences } from '../../../shared/teleprompter-types'
import YlfCheckbox from '@yunlefun/vue/components/YlfCheckbox.vue'
import { useId } from 'vue'
import RecordingSlider from './RecordingSlider.vue'

const preferences = defineModel<TeleprompterPreferences>({ required: true })
const id = useId()
</script>

<template>
  <div class="tp-settings" aria-label="提词设置">
    <div class="tp-setting">
      <span>字号</span><RecordingSlider v-model="preferences.font" label="提词字号" :min="30" :max="76" :step="2" /><output>{{ preferences.font }}<small>px</small></output>
    </div>
    <div class="tp-setting">
      <span>速度</span><RecordingSlider v-model="preferences.speed" label="提词速度" :min="8" :max="80" :step="2" /><output>{{ preferences.speed }}<small>px/s</small></output>
    </div>
    <div class="tp-checks">
      <label :for="`${id}-countdown`"><YlfCheckbox :id="`${id}-countdown`" v-model="preferences.countdown" />3 秒准备</label>
      <label :for="`${id}-mirror`"><YlfCheckbox :id="`${id}-mirror`" v-model="preferences.mirror" />镜像文字</label>
    </div>
  </div>
</template>

<style scoped>
.tp-settings { display: flex; flex-wrap: wrap; align-items: center; gap: 22px; padding: 16px 0; }
.tp-setting { display: flex; align-items: center; gap: 12px; flex: 1 1 220px; font-size: 12px; color: var(--ylf-c-text-2); }
.tp-setting :deep(.ylf-slider) { flex: 1; min-width: 90px; }
.tp-setting output { min-width: 58px; color: var(--ylf-c-text); font-variant-numeric: tabular-nums; }
.tp-setting small { font-size: 10px; color: var(--ylf-c-text-3); margin-left: 4px; }
.tp-checks, .tp-checks label { display: flex; align-items: center; gap: 10px; }
.tp-checks { gap: 20px; font-size: 12px; color: var(--ylf-c-text-2); }
.tp-checks label { cursor: pointer; min-height: 32px; }
@media (pointer: coarse) { .tp-checks label { min-height: 44px; } }
</style>
