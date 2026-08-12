<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { ArrowUpRight, CircleAlert, CircleCheck } from '@lucide/vue'
import { getPublicationWaveIndex, isPublicationPackCurrent, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed } from '#imports'
import { PLATFORM_DISTRIBUTION_GUIDES } from '../../constants/platforms'

interface Props {
  campaign: Campaign
}

const props = defineProps<Props>()
const queueLabel = computed(() => props.campaign.publicationQueue
  ?.map(wave => wave.platforms.map(platform => PLATFORM_LABELS[platform]).join(' / '))
  .join(' → '))
</script>

<template>
  <section class="content-platform-panel">
    <header>
      <div>
        <strong>平台包继承母稿事实</strong>
        <p>平台只保存表达、素材和节奏差异；必发渠道按 Wave 解锁，未入队内容是候选草稿。source revision 不一致时必须重新生成并再次人工确认。{{ queueLabel ? ` 发布队列：${queueLabel}。` : '' }}</p>
      </div>
      <NuxtLink :to="`/publications?campaign=${props.campaign.id}`">
        进入发布审批 <ArrowUpRight :size="14" />
      </NuxtLink>
    </header>

    <article v-for="publication in props.campaign.publications" :key="publication.platform" class="platform-pack">
      <div class="platform-pack-head">
        <div>
          <span>{{ getPublicationWaveIndex(props.campaign, publication.platform) >= 0 ? `WAVE ${String(getPublicationWaveIndex(props.campaign, publication.platform) + 1).padStart(2, '0')} · ` : 'OPTIONAL · ' }}{{ publication.platform.toUpperCase() }}</span>
          <strong>{{ PLATFORM_LABELS[publication.platform] }}</strong>
        </div>
        <span :class="isPublicationPackCurrent(props.campaign, publication) ? 'current' : 'stale'">
          <CircleCheck v-if="isPublicationPackCurrent(props.campaign, publication)" :size="14" />
          <CircleAlert v-else :size="14" />
          {{ publication.pack ? `SOURCE REV ${publication.pack.sourceRevision}` : '尚未生成' }}
        </span>
      </div>
      <template v-if="publication.pack">
        <div class="platform-strategy">
          <p><span>渠道任务</span>{{ PLATFORM_DISTRIBUTION_GUIDES[publication.platform].role }}</p>
          <p><span>内容复用</span>{{ PLATFORM_DISTRIBUTION_GUIDES[publication.platform].reuse }}</p>
          <p><span>发布核验</span>{{ PLATFORM_DISTRIBUTION_GUIDES[publication.platform].checklist }}</p>
        </div>
        <h3>{{ publication.pack.title }}</h3>
        <p>{{ publication.pack.summary }}</p>
        <pre>{{ publication.pack.body }}</pre>
        <div class="platform-pack-foot">
          <span v-for="tag in publication.pack.tags" :key="tag">#{{ tag }}</span>
          <code>{{ publication.pack.contentHash.slice(0, 12) }}</code>
        </div>
      </template>
      <p v-else class="platform-pack-empty">
        等待从当前母稿生成平台包。
      </p>
    </article>
  </section>
</template>

<style scoped>
.content-platform-panel {
  display: grid;
  gap: 14px;
}

.content-platform-panel > header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 28px;
  padding: 3px 0 12px;
}

.content-platform-panel > header strong {
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: 1.5rem;
}

.content-platform-panel > header p {
  max-width: 680px;
  margin: 8px 0 0;
  color: var(--ink-soft);
  font-size: 0.76rem;
  line-height: 1.7;
}

.content-platform-panel > header a {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 7px;
  color: var(--interactive);
  font-size: 0.74rem;
  font-weight: 700;
}

.platform-pack {
  padding: 20px;
  border: 1px solid var(--line);
  background: var(--panel-background);
}

.platform-pack-head,
.platform-pack-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.platform-pack-head > div > span {
  display: block;
  color: var(--ink-soft);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.61rem;
}

.platform-pack-head > div > strong {
  display: block;
  margin-top: 5px;
}

.platform-pack-head > span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.64rem;
}

.platform-pack-head .current {
  color: var(--success);
}

.platform-pack-head .stale {
  color: var(--warning);
}

.platform-pack h3 {
  margin: 25px 0 7px;
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: 1.25rem;
}

.platform-strategy {
  display: grid;
  gap: 8px;
  margin-top: 18px;
  padding: 12px 14px;
  border-left: 2px solid var(--warning);
  background: rgb(255 216 2 / 0.045);
}

.platform-strategy p {
  display: grid;
  gap: 10px;
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.7rem;
  line-height: 1.55;
  grid-template-columns: 4.5rem minmax(0, 1fr);
}

.platform-strategy span {
  color: var(--warning);
  font-family: 'SFMono-Regular', Consolas, monospace;
}

.platform-pack > p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.75rem;
  line-height: 1.7;
}

.platform-pack pre {
  overflow: auto;
  max-height: 360px;
  margin: 18px 0 0;
  padding: 16px;
  border-left: 2px solid var(--interactive);
  color: var(--ink);
  background: var(--surface-subtle);
  font-family: 'IBM Plex Sans', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 0.76rem;
  line-height: 1.75;
  white-space: pre-wrap;
}

.platform-pack-foot {
  flex-wrap: wrap;
  margin-top: 16px;
  color: var(--ink-soft);
  font-size: 0.65rem;
}

.platform-pack-foot span {
  color: var(--interactive);
}

.platform-pack-foot code {
  margin-left: auto;
}

.platform-pack-empty {
  margin-top: 20px !important;
}

@media (max-width: 720px) {
  .content-platform-panel > header {
    align-items: start;
    flex-direction: column;
  }
}
</style>
