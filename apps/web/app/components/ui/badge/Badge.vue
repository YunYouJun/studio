<script setup lang="ts">
import type { PrimitiveProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import type { BadgeVariants } from './index'
import { Primitive } from 'reka-ui'
import { cn } from '../../../lib/utils'
import { badgeVariants } from './index'

interface Props extends PrimitiveProps {
  class?: HTMLAttributes['class']
  variant?: BadgeVariants['variant']
}

const props = withDefaults(defineProps<Props>(), {
  as: 'span',
  variant: 'default',
})
</script>

<template>
  <Primitive
    data-slot="badge"
    :as="props.as"
    :as-child="props.asChild"
    :class="cn(badgeVariants({ variant: props.variant }), props.class)"
  >
    <slot />
  </Primitive>
</template>
