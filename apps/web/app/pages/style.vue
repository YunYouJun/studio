<script setup lang="ts">
import { useSeoMeta } from '#imports'
import styleSource from '../../../../DESIGN.md?raw'
import CreatorStyleWorkspace from '../components/style/CreatorStyleWorkspace.vue'

useSeoMeta({ title: '视频风格', description: '小云梦工坊的创作约定、静态样张与样片校准入口。' })
</script>

<template>
  <CreatorStyleWorkspace :source="styleSource" />
</template>
