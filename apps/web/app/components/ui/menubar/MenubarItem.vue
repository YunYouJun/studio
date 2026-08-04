<script setup lang="ts">
import type { MenubarItemEmits, MenubarItemProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { MenubarItem, useForwardPropsEmits } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends MenubarItemProps {
  class?: HTMLAttributes['class']
  current?: boolean
  variant?: 'default' | 'danger'
}

const props = withDefaults(defineProps<Props>(), {
  current: false,
  variant: 'default',
})
const emit = defineEmits<MenubarItemEmits>()
const forwarded = useForwardPropsEmits(props, emit)
</script>

<template>
  <MenubarItem
    v-bind="forwarded"
    :data-current="props.current ? '' : undefined"
    :data-variant="props.variant"
    :class="cn('ui-menubar-item', props.class)"
  >
    <slot />
  </MenubarItem>
</template>
