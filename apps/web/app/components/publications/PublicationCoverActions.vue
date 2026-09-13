<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import { computed } from '#imports'
import { createCoverEditorUrl } from '../../utils/cover-project-links'

interface Props {
  editorOrigin: string
  projectRef?: string
  platform?: string
}

const props = defineProps<Props>()

const editorUrl = computed(() => createCoverEditorUrl(props.editorOrigin, props.projectRef, props.platform))
</script>

<template>
  <a
    v-if="props.projectRef"
    class="cover-editor-link focus-ring"
    :href="editorUrl"
    rel="noreferrer"
    target="_blank"
  >
    <span>
      <strong>在封面生成器中微调</strong>
      <small>载入对应平台封面，检查裁切与文字遮挡后重新导出</small>
    </span>
    <ArrowUpRight :size="16" />
  </a>
</template>

<style scoped>
.cover-editor-link {
  min-height: 3.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border: 1px solid rgb(58 143 121 / 0.3);
  border-radius: 0.75rem;
  padding: 0.7rem 0.8rem;
  background: rgb(58 143 121 / 0.08);
  color: var(--signal);
  text-decoration: none;
}

.cover-editor-link span,
.cover-editor-link strong,
.cover-editor-link small {
  display: block;
}

.cover-editor-link small {
  margin-top: 0.2rem;
  color: var(--ink-soft);
  font-size: 0.72rem;
}
</style>
