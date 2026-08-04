<script setup lang="ts">
import type { MenubarLabelProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { MenubarLabel } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends MenubarLabelProps {
  class?: HTMLAttributes['class']
}

const props = defineProps<Props>()
</script>

<template>
  <MenubarLabel v-bind="props" :class="cn('ui-menubar-label', props.class)">
    <slot />
  </MenubarLabel>
</template>
