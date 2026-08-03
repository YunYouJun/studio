<script setup lang="ts">
import type { TabsListProps } from 'reka-ui'
import { TabsList } from 'reka-ui'

const props = defineProps<TabsListProps>()
</script>

<template>
  <TabsList v-bind="props" class="ui-tabs-list">
    <slot />
  </TabsList>
</template>
