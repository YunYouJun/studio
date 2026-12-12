<script setup lang="ts">
import { computed, useRoute, useSeoMeta } from '#imports'
import PortraitPreviewWorkbench from '../components/portrait-preview/PortraitPreviewWorkbench.vue'

useSeoMeta({ title: '竖屏遮挡预览', description: '在抖音与小红书竖屏界面中检查 9:16 成片的安全区、遮挡与机型裁切。' })

const route = useRoute()
const initialSrc = computed(() => {
  const value = route.query.src
  return typeof value === 'string' ? value : ''
})
const initialLabel = computed(() => {
  const value = route.query.label
  return typeof value === 'string' ? value : ''
})
</script>

<template>
  <PortraitPreviewWorkbench :initial-src="initialSrc" :initial-label="initialLabel" />
</template>
