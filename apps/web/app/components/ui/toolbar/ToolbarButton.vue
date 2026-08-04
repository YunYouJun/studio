<script setup lang="ts">
import type { ToolbarButtonProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import type { ButtonVariants } from '../button'
import { ToolbarButton } from 'reka-ui'
import { cn } from '../../../lib/utils'
import { buttonVariants } from '../button'

interface Props extends ToolbarButtonProps {
  class?: HTMLAttributes['class']
  size?: ButtonVariants['size']
  variant?: ButtonVariants['variant']
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<Props>(), {
  as: 'button',
  size: 'default',
  variant: 'default',
})
</script>

<template>
  <ToolbarButton
    v-bind="$attrs"
    :as="props.as"
    :as-child="props.asChild"
    :disabled="props.disabled"
    :class="cn(buttonVariants({ size: props.size, variant: props.variant }), props.class)"
  >
    <slot />
  </ToolbarButton>
</template>
