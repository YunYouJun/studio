<script setup lang="ts">
import type { ToolbarRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { ToolbarRoot } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends ToolbarRootProps {
  class?: HTMLAttributes['class']
}

const props = withDefaults(defineProps<Props>(), {
  orientation: 'horizontal',
})
</script>

<template>
  <ToolbarRoot v-bind="props" :class="cn('ui-toolbar', props.class)">
    <slot />
  </ToolbarRoot>
</template>
