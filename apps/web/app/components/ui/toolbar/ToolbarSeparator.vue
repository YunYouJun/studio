<script setup lang="ts">
import type { ToolbarSeparatorProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { ToolbarSeparator } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends ToolbarSeparatorProps {
  class?: HTMLAttributes['class']
}

const props = defineProps<Props>()
</script>

<template>
  <ToolbarSeparator v-bind="props" :class="cn('ui-toolbar-separator', props.class)" />
</template>
