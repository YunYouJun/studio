<script setup lang="ts">
import type { TabsRootEmits, TabsRootProps } from 'reka-ui'
import { TabsRoot, useForwardPropsEmits } from 'reka-ui'

const props = defineProps<TabsRootProps>()
const emit = defineEmits<TabsRootEmits>()
const forwarded = useForwardPropsEmits(props, emit)
</script>

<template>
  <TabsRoot v-slot="slotProps" v-bind="forwarded" class="ui-tabs">
    <slot v-bind="slotProps" />
  </TabsRoot>
</template>
