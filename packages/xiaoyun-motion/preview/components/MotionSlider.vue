<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
// YlfSlider 0.3.0 does not expose thumb labels. Reuse its styles and keep Reka's keyboard behavior.
import '@yunlefun/vue/components/YlfSlider.vue'

withDefaults(defineProps<{ label: string, min: number, max: number, step: number, disabled?: boolean }>(), { disabled: false })
const emit = defineEmits<{ valueCommit: [value: number[]] }>()
const model = defineModel<number[]>({ required: true })
</script>

<template>
  <SliderRoot v-model="model" :min="min" :max="max" :step="step" :disabled="disabled" class="ylf-slider" @value-commit="emit('valueCommit', $event)">
    <SliderTrack class="ylf-slider__track">
      <SliderRange class="ylf-slider__range" />
    </SliderTrack>
    <SliderThumb class="ylf-slider__thumb" :aria-label="label" />
  </SliderRoot>
</template>
