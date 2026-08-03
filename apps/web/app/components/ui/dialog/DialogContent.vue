<script setup lang="ts">
import type { DialogContentEmits, DialogContentProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { X } from '@lucide/vue'
import {
  DialogClose,
  DialogOverlay,
  DialogPortal,
  DialogContent as RekaDialogContent,
  useForwardPropsEmits,
} from 'reka-ui'
import { cn } from '../../../lib/utils'

defineOptions({ inheritAttrs: false })

const props = defineProps<Props>()

const emit = defineEmits<DialogContentEmits>()

interface Props extends DialogContentProps {
  class?: HTMLAttributes['class']
}

const forwarded = useForwardPropsEmits(props, emit)
</script>

<template>
  <DialogPortal>
    <DialogOverlay class="ui-dialog-overlay" />
    <RekaDialogContent
      v-bind="{ ...$attrs, ...forwarded }"
      :class="cn('ui-dialog-content', props.class)"
    >
      <slot />
      <DialogClose class="ui-dialog-close focus-ring" aria-label="关闭">
        <X :size="18" />
      </DialogClose>
    </RekaDialogContent>
  </DialogPortal>
</template>
