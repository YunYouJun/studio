<script setup lang="ts">
import type { DialogTitleProps } from 'reka-ui'
import { DialogTitle } from 'reka-ui'

const props = defineProps<DialogTitleProps>()
</script>

<template>
  <DialogTitle v-bind="props" class="ui-dialog-title">
    <slot />
  </DialogTitle>
</template>
