<script setup lang="ts">
import type { Component } from 'vue'
import type { StudioToolIcon } from '#shared/studio-tools'
import {
  Activity,
  Blocks,
  BookOpenText,
  ChartNoAxesGantt,
  Clapperboard,
  CloudUpload,
  Film,
  FolderOpen,
  HelpCircle,
  Layers,
  LibraryBig,
  Mic,
  Palette,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Volume2,
} from '@lucide/vue'
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  name: StudioToolIcon
  size?: number
}>(), {
  size: 16,
})

const ICONS: Record<StudioToolIcon, Component> = {
  'activity': Activity,
  'blocks': Blocks,
  'book-open': BookOpenText,
  'chart-gantt': ChartNoAxesGantt,
  'clapperboard': Clapperboard,
  'cloud-sync': CloudUpload,
  'film': Film,
  'folder-open': FolderOpen,
  'help-circle': HelpCircle,
  'layers': Layers,
  'library': LibraryBig,
  'mic': Mic,
  'palette': Palette,
  'shield-check': ShieldCheck,
  'smartphone': Smartphone,
  'sparkles': Sparkles,
  'terminal': Terminal,
  'volume-2': Volume2,
}

const component = computed(() => ICONS[props.name])
</script>

<template>
  <component :is="component" :size="size" aria-hidden="true" />
</template>
