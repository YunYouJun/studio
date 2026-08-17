<script setup lang="ts">
import type { PublicationMarkdownSource } from '@yunyoujun/studio-core'
import type { BlogMarkdownImport } from '../../../shared/blog-markdown-source'
import { Cloud, ExternalLink, RefreshCw, Unlink } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { computed, shallowRef, useRuntimeConfig, watch } from '#imports'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

interface Props {
  source?: PublicationMarkdownSource
}

interface Emits {
  clear: []
  imported: [value: BlogMarkdownImport]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const config = useRuntimeConfig()
const repository = 'YunYouJun/yunyoujun.github.io' as const
const branch = 'valaxy' as const
const path = shallowRef('pages/_drafts/')
const warnings = shallowRef<string[]>([])
const { errorMessage, pending, run } = useWorkbenchMutation()

const editorUrl = computed(() => {
  const url = new URL(String(config.public.cloudStackOrigin))
  url.searchParams.set('repository', repository)
  url.searchParams.set('path', path.value)
  return url.toString()
})

watch(() => props.source, (source) => {
  if (source?.path)
    path.value = source.path
}, { immediate: true })

async function importSource(): Promise<void> {
  const result = await run(() => $fetch<BlogMarkdownImport>('/api/publication-sources/blog', {
    body: {
      branch,
      path: path.value,
      repository,
    },
    method: 'POST',
  }))
  if (!result)
    return
  warnings.value = result.warnings
  emit('imported', result)
}

function clearSource(): void {
  warnings.value = []
  emit('clear')
}
</script>

<template>
  <fieldset class="markdown-source-panel">
    <legend><Cloud :size="15" />博客 Markdown 源稿</legend>
    <p>公众号正文读取博客源稿并固定到 GitHub revision；正文只维护一份，Studio 保存可审批的发布快照。</p>
    <div class="markdown-source-controls">
      <label>
        <span>源稿路径 · {{ repository }}@{{ branch }}</span>
        <Input v-model="path" required pattern="pages/(_drafts|posts)/.+\.md" placeholder="pages/_drafts/my-article.md" />
      </label>
      <div class="markdown-source-actions">
        <Button type="button" variant="outline" :disabled="pending" @click="importSource">
          <RefreshCw :size="15" />{{ pending ? '正在读取' : props.source ? '刷新源稿' : '导入源稿' }}
        </Button>
        <Button as="a" type="button" variant="ghost" :href="editorUrl" target="_blank" rel="noreferrer">
          <ExternalLink :size="15" />在云栈编辑
        </Button>
        <Button v-if="props.source" type="button" variant="ghost" @click="clearSource">
          <Unlink :size="15" />解除绑定
        </Button>
      </div>
    </div>
    <div v-if="props.source" class="markdown-source-revision">
      <span>已固定 {{ props.source.revision.slice(0, 12) }}</span>
      <code>{{ props.source.contentHash.slice(0, 16) }}…</code>
    </div>
    <p v-if="errorMessage" class="form-error" role="alert">
      {{ errorMessage }}
    </p>
    <ul v-if="warnings.length" class="markdown-source-warnings">
      <li v-for="warning in warnings" :key="warning">
        {{ warning }}
      </li>
    </ul>
  </fieldset>
</template>

<style scoped>
.markdown-source-panel {
  display: grid;
  gap: 11px;
  margin: 0;
  padding: 14px;
  border: 1px solid color-mix(in srgb, #07c160 35%, var(--line));
  border-radius: 7px;
  background: color-mix(in srgb, #07c160 4%, var(--surface));
}

.markdown-source-panel legend {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 6px;
  color: var(--ink);
  font-weight: 700;
}

.markdown-source-panel > p,
.markdown-source-warnings {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.68rem;
  line-height: 1.65;
}

.markdown-source-controls {
  display: grid;
  align-items: end;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.markdown-source-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.markdown-source-revision {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  color: var(--ink-faint);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.58rem;
}

.markdown-source-warnings {
  padding-left: 18px;
  color: var(--warning, #9b6a00);
}

@media (max-width: 720px) {
  .markdown-source-controls {
    grid-template-columns: 1fr;
  }
}
</style>
