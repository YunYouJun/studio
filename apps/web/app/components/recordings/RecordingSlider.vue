<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import { computed } from 'vue'
// Published YlfSlider lacks a thumb label prop; reuse its skin with labelled Reka behavior.
import '@yunlefun/vue/components/YlfSlider.vue'

defineProps<{ label: string, min: number, max: number, step?: number }>()
const value = defineModel<number>({ required: true })
const values = computed({
  get: () => [value.value],
  set: (next: number[]) => { value.value = next[0] ?? value.value },
})
</script>

<template>
  <SliderRoot v-model="values" :min="min" :max="max" :step="step ?? 1" class="ylf-slider">
    <SliderTrack class="ylf-slider__track">
      <SliderRange class="ylf-slider__range" />
    </SliderTrack>
    <SliderThumb class="ylf-slider__thumb" :aria-label="label" />
  </SliderRoot>
</template>
