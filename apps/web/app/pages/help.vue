<script setup lang="ts">
import { useSeoMeta } from '#imports'
import StudioHelpWorkspace from '../components/help/StudioHelpWorkspace.vue'

useSeoMeta({
  title: 'Studio 帮助',
  description: '了解 Studio 的发布工作流、批准约束与审计边界。',
})
</script>

<template>
  <StudioHelpWorkspace />
</template>
