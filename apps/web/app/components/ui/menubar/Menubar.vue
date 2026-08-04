<script setup lang="ts">
import type { MenubarRootEmits, MenubarRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { MenubarRoot, useForwardPropsEmits } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends MenubarRootProps {
  class?: HTMLAttributes['class']
}

const props = defineProps<Props>()
const emit = defineEmits<MenubarRootEmits>()
const forwarded = useForwardPropsEmits(props, emit)
</script>

<template>
  <MenubarRoot v-slot="slotProps" v-bind="forwarded" :class="cn('ui-menubar', props.class)">
    <slot v-bind="slotProps" />
  </MenubarRoot>
</template>
