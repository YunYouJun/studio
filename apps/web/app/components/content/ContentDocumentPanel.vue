<script setup lang="ts">
import type { CampaignContentDocument } from '@yunyoujun/studio-core'
import { FileText } from '@lucide/vue'

interface Props {
  document: CampaignContentDocument
}

const props = defineProps<Props>()
</script>

<template>
  <section class="content-document-panel">
    <header>
      <div>
        <FileText :size="17" />
        <strong>{{ props.document.label }}</strong>
      </div>
      <span>SOURCE REV {{ props.document.sourceRevision }}</span>
    </header>
    <div class="content-document-meta">
      <span>{{ props.document.artifactRef ?? 'Studio durable snapshot' }}</span>
      <code>{{ props.document.contentHash.slice(0, 12) }}</code>
    </div>
    <pre>{{ props.document.markdown }}</pre>
  </section>
</template>

<style scoped>
.content-document-panel {
  overflow: hidden;
  border: 1px solid var(--line);
  background: var(--panel-background);
}

.content-document-panel > header,
.content-document-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
}

.content-document-panel > header > div {
  display: flex;
  align-items: center;
  gap: 9px;
}

.content-document-panel > header > span,
.content-document-meta {
  color: var(--ink-soft);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.66rem;
}

.content-document-meta span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content-document-meta code {
  color: var(--interactive);
}

.content-document-panel pre {
  overflow: auto;
  max-height: 68vh;
  margin: 0;
  padding: clamp(20px, 4vw, 42px);
  color: var(--ink);
  font-family: 'IBM Plex Sans', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 0.88rem;
  line-height: 1.9;
  white-space: pre-wrap;
}
</style>
