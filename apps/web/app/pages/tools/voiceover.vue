<script setup lang="ts">
import { computed, useRoute, useSeoMeta } from '#imports'
import VoiceoverWorkbench from '../../components/tools/VoiceoverWorkbench.vue'

useSeoMeta({
  title: '本地配音台',
  description: '可视化调用本机 MLX 配音流水线：静态预检、门禁核验、单句热更新与 WAV 试听。',
})

const route = useRoute()
const initialSpec = computed(() => typeof route.query.spec === 'string' ? route.query.spec : '')
</script>

<template>
  <VoiceoverWorkbench :initial-spec="initialSpec" />
</template>
