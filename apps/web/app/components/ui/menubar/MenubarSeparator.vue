<script setup lang="ts">
import type { MenubarSeparatorProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { MenubarSeparator } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends MenubarSeparatorProps {
  class?: HTMLAttributes['class']
}

const props = defineProps<Props>()
</script>

<template>
  <MenubarSeparator v-bind="props" :class="cn('ui-menubar-separator', props.class)" />
</template>
