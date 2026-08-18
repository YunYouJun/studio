<script setup lang="ts">
import type { PlatformId } from '@yunyoujun/studio-core'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { PLATFORM_ICON_CLASSES, PLATFORM_ICON_COLORS } from '../constants/platforms'

interface Props {
  platform: PlatformId
}

const props = defineProps<Props>()
</script>

<template>
  <span class="inline-flex gap-1.5 items-center">
    <span
      aria-hidden="true"
      class="shrink-0 size-4 block"
      :class="PLATFORM_ICON_CLASSES[props.platform]"
      :style="{ color: PLATFORM_ICON_COLORS[props.platform] }"
    />
    <span>{{ PLATFORM_LABELS[props.platform] }}</span>
  </span>
</template>
