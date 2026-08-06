<script setup lang="ts">
import type { MenubarContentProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { MenubarContent, MenubarPortal } from 'reka-ui'
import { cn } from '../../../lib/utils'

interface Props extends MenubarContentProps {
  class?: HTMLAttributes['class']
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<Props>(), {
  align: 'start',
  sideOffset: 4,
})
</script>

<template>
  <MenubarPortal>
    <MenubarContent v-bind="{ ...$attrs, ...props }" :class="cn('ui-menubar-content', props.class)">
      <slot />
    </MenubarContent>
  </MenubarPortal>
</template>
