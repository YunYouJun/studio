<script setup lang="ts">
import { computed, useRoute, useSeoMeta } from '#imports'
import VideoQaWorkbench from '../../components/tools/VideoQaWorkbench.vue'

useSeoMeta({
  title: '视频运动体检',
  description: '在 Studio 内直接运行 stillness 运动量条体检，排查假静态、构图停滞与一帧硬切。',
})

const route = useRoute()
const initialVideo = computed(() => typeof route.query.video === 'string' ? route.query.video : '')
</script>

<template>
  <VideoQaWorkbench :initial-video="initialVideo" />
</template>
