<script setup lang="ts">
import type { MenubarTriggerProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { MenubarTrigger } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends MenubarTriggerProps {
  class?: HTMLAttributes['class']
}

const props = defineProps<Props>()
</script>

<template>
  <MenubarTrigger v-bind="props" :class="cn('ui-menubar-trigger focus-ring', props.class)">
    <slot />
  </MenubarTrigger>
</template>
