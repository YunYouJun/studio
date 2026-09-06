<script setup lang="ts">
import type { Campaign, ContentSeries } from '@yunyoujun/studio-core'
import { ArrowRight, Clapperboard, ListChecks, RadioTower } from '@lucide/vue'
import { getCampaignWorkbenchView, getSeriesCampaigns, getSeriesVoiceoverProfile } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed } from '#imports'
import PlatformLabel from '../PlatformLabel.vue'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import SeriesVoiceoverProfile from './SeriesVoiceoverProfile.vue'

interface Props {
  campaigns: Campaign[]
  series: ContentSeries
}

const props = defineProps<Props>()

const episodes = computed(() => getSeriesCampaigns(props.campaigns, props.series.id))
const createEpisodeUrl = computed(() => `/?view=planning&series=${encodeURIComponent(props.series.id)}&create=1`)
const voiceoverProfile = computed(() => getSeriesVoiceoverProfile(props.series))

function getCampaignUrl(campaign: Campaign): string {
  const view = getCampaignWorkbenchView(campaign.stage)
  return `/?view=${view}&campaign=${encodeURIComponent(campaign.id)}`
}

const phaseOneSteps = [
  '录制一条可复现的站点演示路径',
  '生成脚本、分镜、中文配音与词级字幕',
  '渲染 B站横版与抖音竖版投稿包',
  '生成平台封面并进入人工批准',
]
</script>

<template>
  <article class="series-detail">
    <header class="series-detail-head">
      <div>
        <span class="utility-label">Active content series</span>
        <h1>{{ props.series.title }}</h1>
        <p>{{ props.series.tagline }}</p>
      </div>
      <Badge :variant="props.series.status === 'active' ? 'success' : 'muted'">
        {{ props.series.status === 'active' ? '连载中' : props.series.status }}
      </Badge>
    </header>

    <div class="series-readout">
      <div><span>EPISODES</span><strong>{{ String(episodes.length).padStart(2, '0') }}</strong></div>
      <div><span>REVISION</span><strong>{{ String(props.series.revision).padStart(2, '0') }}</strong></div>
      <div class="series-platforms">
        <span>DEFAULT CHANNELS</span>
        <p><PlatformLabel v-for="platform in props.series.defaultPlatforms" :key="platform" :platform="platform" /></p>
      </div>
    </div>

    <section class="series-brief">
      <div>
        <span class="utility-label">Positioning</span>
        <p>{{ props.series.summary }}</p>
      </div>
      <div class="series-next-action">
        <RadioTower :size="18" />
        <div><span>当前下一步</span><strong>{{ props.series.nextAction }}</strong></div>
      </div>
    </section>

    <SeriesVoiceoverProfile
      v-if="voiceoverProfile"
      :profile="voiceoverProfile"
    />

    <section class="series-phase">
      <header>
        <div><span class="utility-label">Phase 01</span><h2>先跑通可审核的投稿包</h2></div>
        <ListChecks :size="24" />
      </header>
      <ol>
        <li v-for="(step, index) in phaseOneSteps" :key="step">
          <span>{{ String(index + 1).padStart(2, '0') }}</span><p>{{ step }}</p>
        </li>
      </ol>
    </section>

    <section class="series-episodes">
      <header>
        <div><span class="utility-label">Episode queue</span><h2>栏目选题</h2></div>
        <Button as-child size="sm">
          <NuxtLink :to="createEpisodeUrl">
            <Clapperboard :size="15" />创建一期内容
          </NuxtLink>
        </Button>
      </header>
      <div v-if="episodes.length" class="series-episode-list">
        <NuxtLink v-for="campaign in episodes" :key="campaign.id" :to="getCampaignUrl(campaign)">
          <span>{{ campaign.series?.episodeNumber ? `#${String(campaign.series.episodeNumber).padStart(2, '0')}` : '待定' }}</span>
          <div><strong>{{ campaign.title }}</strong><p>{{ campaign.nextAction || campaign.promotionReason }}</p></div>
          <ArrowRight :size="17" />
        </NuxtLink>
      </div>
      <div v-else class="series-empty">
        <Clapperboard :size="22" />
        <p>专栏已经建立，第一期仍保持开放；先选择最容易在一分钟内展示价值的项目。</p>
      </div>
    </section>
  </article>
</template>

<style scoped>
.series-detail {
  display: grid;
  min-width: 0;
  gap: 24px;
  padding: 30px;
  border: 1px solid var(--line);
  background: linear-gradient(145deg, rgb(var(--interactive-rgb) / 0.055), transparent 34%), var(--paper-deep);
}

.series-detail-head,
.series-phase > header,
.series-episodes > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.series-detail-head h1,
.series-phase h2,
.series-episodes h2,
.series-detail-head p,
.series-brief p,
.series-episode-list p,
.series-empty p {
  margin: 0;
}

.series-detail-head h1 {
  margin-top: 8px;
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: clamp(2.4rem, 5vw, 4.8rem);
  line-height: 0.95;
}

.series-detail-head p {
  margin-top: 14px;
  color: var(--interactive-hover);
  font-size: 1.05rem;
}

.series-readout {
  display: grid;
  grid-template-columns: 140px 140px minmax(0, 1fr);
  border-block: 1px solid var(--line);
}

.series-readout > div {
  display: grid;
  min-height: 98px;
  align-content: center;
  gap: 7px;
  padding: 18px;
  border-right: 1px solid var(--line);
}

.series-readout > div:last-child {
  border-right: 0;
}

.series-readout span,
.series-next-action span {
  color: var(--ink-soft);
  font-size: 0.7rem;
  letter-spacing: 0.12em;
}

.series-readout strong {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 1.8rem;
}

.series-platforms p {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 0;
}

.series-brief {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 0.72fr);
  gap: 18px;
}

.series-brief > div {
  padding: 20px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
}

.series-brief p {
  margin-top: 10px;
  color: var(--ink-soft);
  line-height: 1.75;
}

.series-next-action {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  border-color: rgb(var(--warning-rgb) / 0.45) !important;
}

.series-next-action div {
  display: grid;
  gap: 8px;
}

.series-phase,
.series-episodes {
  display: grid;
  gap: 16px;
}

.series-phase h2,
.series-episodes h2 {
  margin-top: 5px;
  font-size: 1.25rem;
}

.series-phase ol {
  display: grid;
  margin: 0;
  padding: 0;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  list-style: none;
}

.series-phase li {
  min-height: 128px;
  padding: 18px;
  border: 1px solid var(--line);
  border-right: 0;
}

.series-phase li:last-child {
  border-right: 1px solid var(--line);
}

.series-phase li span {
  color: var(--interactive);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.78rem;
}

.series-phase li p {
  margin: 22px 0 0;
  color: var(--ink-soft);
  line-height: 1.55;
}

.series-episode-list,
.series-empty {
  border: 1px solid var(--line);
}

.series-episode-list > a {
  display: grid;
  align-items: center;
  gap: 16px;
  padding: 16px 18px;
  border-bottom: 1px solid var(--line);
  grid-template-columns: auto minmax(0, 1fr) auto;
}

.series-episode-list > a:last-child {
  border-bottom: 0;
}

.series-episode-list > a > span {
  color: var(--interactive);
  font-family: 'IBM Plex Mono', monospace;
}

.series-episode-list p {
  margin-top: 5px;
  color: var(--ink-soft);
}

.series-empty {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 24px;
  color: var(--ink-soft);
}

@media (max-width: 980px) {
  .series-readout,
  .series-brief,
  .series-phase ol {
    grid-template-columns: 1fr;
  }

  .series-readout > div,
  .series-phase li {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .series-readout > div:last-child,
  .series-phase li:last-child {
    border-bottom: 0;
  }
}
</style>
