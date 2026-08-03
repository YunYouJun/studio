<script setup lang="ts">
import type { TabsTriggerProps } from 'reka-ui'
import { TabsTrigger } from 'reka-ui'

const props = defineProps<TabsTriggerProps>()
</script>

<template>
  <TabsTrigger v-bind="props" class="ui-tabs-trigger focus-ring">
    <slot />
  </TabsTrigger>
</template>
