<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { cn } from '../../../lib/utils'

defineOptions({ inheritAttrs: false })

const props = defineProps<Props>()

const emit = defineEmits<Emits>()

interface Props {
  class?: HTMLAttributes['class']
  modelValue?: number | string
}

interface Emits {
  (event: 'update:modelValue', value: number | string): void
}

const model = computed({
  get: () => props.modelValue ?? '',
  set: value => emit('update:modelValue', value),
})
</script>

<template>
  <textarea
    v-model="model"
    v-bind="$attrs"
    data-slot="textarea"
    :class="cn('ui-textarea focus-ring', props.class)"
  />
</template>
