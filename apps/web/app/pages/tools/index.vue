<script setup lang="ts">
import { useSeoMeta } from '#imports'
import StudioToolsWorkbench from '../../components/tools/StudioToolsWorkbench.vue'

useSeoMeta({
  title: '工具台',
  description: '统一索引 Studio 内置工作台、本机 CLI 流水线与复用的业界工具。',
})
</script>

<template>
  <StudioToolsWorkbench />
</template>
