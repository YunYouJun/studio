<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { Check, GitCommitHorizontal, Link2 } from '@lucide/vue'
import { hasAlignedCampaignContent, isPublicationPackCurrent } from '@yunyoujun/studio-core'
import { computed } from '#imports'

interface Props {
  campaign: Campaign
}

const props = defineProps<Props>()
const content = computed(() => props.campaign.content)
const boundPackCount = computed(() => props.campaign.publications.filter(publication => (
  isPublicationPackCurrent(props.campaign, publication)
)).length)
</script>

<template>
  <aside v-if="content" class="source-revision-rail">
    <header>
      <GitCommitHorizontal :size="17" />
      <div><span>SOURCE REVISION</span><strong>{{ String(content.sourceRevision).padStart(2, '0') }}</strong></div>
    </header>
    <code>{{ content.contentHash }}</code>

    <div class="source-binding-status" :data-aligned="hasAlignedCampaignContent(props.campaign)">
      <Check :size="14" />
      <span>Brief / 脚本 / 分镜 / 视频</span>
    </div>

    <ol>
      <li><span>01</span><strong>BRIEF</strong><code>{{ content.brief.contentHash.slice(0, 8) }}</code></li>
      <li><span>02</span><strong>SCRIPT</strong><code>{{ content.script.contentHash.slice(0, 8) }}</code></li>
      <li><span>03</span><strong>BOARD</strong><code>{{ content.storyboard.contentHash.slice(0, 8) }}</code></li>
      <li><span>04</span><strong>VIDEO</strong><code>{{ content.videoPreviews[0]?.contentHash.slice(0, 8) ?? 'pending' }}</code></li>
      <li><span>05</span><strong>PACKS</strong><code>{{ boundPackCount }}/{{ props.campaign.publications.length }}</code></li>
    </ol>

    <footer>
      <Link2 :size="14" />
      <p>Campaign REV {{ props.campaign.revision }} 管并发；SOURCE REV {{ content.sourceRevision }} 管内容血缘，两者不再混用。</p>
    </footer>
  </aside>
</template>

<style scoped>
.source-revision-rail {
  position: sticky;
  min-width: 0;
  top: 92px;
  align-self: start;
  border: 1px solid var(--line-strong);
  background: var(--control-background);
}

.source-revision-rail > header {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 16px;
  border-bottom: 1px solid var(--line);
  color: var(--interactive);
}

.source-revision-rail > header span,
.source-revision-rail > header strong {
  display: block;
}

.source-revision-rail > header span {
  color: var(--ink-soft);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.59rem;
  letter-spacing: 0.1em;
}

.source-revision-rail > header strong {
  margin-top: 4px;
  font-size: 1.35rem;
}

.source-revision-rail > code {
  display: block;
  overflow: hidden;
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
  color: var(--ink-soft);
  font-size: 0.62rem;
  text-overflow: ellipsis;
}

.source-binding-status {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 14px;
  padding: 9px;
  color: var(--success);
  background: rgb(var(--success-rgb) / 0.08);
  font-size: 0.66rem;
}

.source-revision-rail ol {
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--line);
  list-style: none;
}

.source-revision-rail li {
  display: grid;
  align-items: center;
  gap: 9px;
  padding: 11px 14px;
  border-bottom: 1px solid var(--line);
  grid-template-columns: 22px 1fr auto;
  font-size: 0.66rem;
}

.source-revision-rail li > span,
.source-revision-rail li > code {
  color: var(--ink-soft);
  font-family: 'SFMono-Regular', Consolas, monospace;
}

.source-revision-rail li > strong {
  letter-spacing: 0.06em;
}

.source-revision-rail footer {
  display: flex;
  gap: 9px;
  padding: 15px;
  color: var(--warning);
}

.source-revision-rail footer svg {
  flex: none;
  margin-top: 2px;
}

.source-revision-rail footer p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.65rem;
  line-height: 1.65;
}
</style>
