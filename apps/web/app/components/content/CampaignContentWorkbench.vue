<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { ArrowLeft, ArrowUpRight, CircleDotDashed, FileText, Film, Layers3, PanelsTopLeft } from '@lucide/vue'
import { CAMPAIGN_STAGE_LABELS } from '@yunyoujun/studio-core'
import { NuxtLink } from '#components'
import { computed, useRoute, useRouter } from '#imports'
import CampaignMeasurements from '../publications/CampaignMeasurements.vue'
import RecordingScriptPreview from '../recordings/RecordingScriptPreview.vue'
import { Badge } from '../ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'
import ContentDocumentPanel from './ContentDocumentPanel.vue'
import ContentPlatformPanel from './ContentPlatformPanel.vue'
import ContentVideoPanel from './ContentVideoPanel.vue'
import MasterReceiptImport from './MasterReceiptImport.vue'
import ProductionAdoption from './ProductionAdoption.vue'
import SourceRevisionRail from './SourceRevisionRail.vue'
import VideoProductionHandoff from './VideoProductionHandoff.vue'

interface Props {
  campaign: Campaign
}

const props = defineProps<Props>()
const emit = defineEmits<{ changed: [] }>()
const route = useRoute()
const router = useRouter()
const tabNames = ['brief', 'recording-script', 'script', 'storyboard', 'video', 'platforms', 'measurements']
const activeTab = computed({
  get: () => typeof route.query.tab === 'string' && tabNames.includes(route.query.tab) ? route.query.tab : 'brief',
  set: (tab: string | number) => { void router.replace({ query: { ...route.query, tab: String(tab) } }) },
})
</script>

<template>
  <div v-if="props.campaign.content" class="campaign-content-workbench">
    <header class="content-workbench-head">
      <div class="content-head-nav">
        <NuxtLink to="/" class="content-back-link">
          <ArrowLeft :size="14" />项目队列
        </NuxtLink>
        <span>/</span>
        <span>CONTENT WORKBENCH</span>
      </div>
      <div class="content-head-main">
        <div>
          <div class="content-head-status">
            <Badge variant="signal">
              SOURCE REV {{ props.campaign.content.sourceRevision }}
            </Badge>
            <span>CAMPAIGN REV {{ props.campaign.revision }}</span>
            <span>{{ CAMPAIGN_STAGE_LABELS[props.campaign.stage] }}</span>
          </div>
          <h1>{{ props.campaign.title }}</h1>
          <p>{{ props.campaign.summary }}</p>
        </div>
        <a :href="props.campaign.projectUrl" target="_blank" rel="noreferrer">
          核对项目事实源 <ArrowUpRight :size="15" />
        </a>
      </div>
    </header>

    <div class="source-tape" aria-label="内容源版本说明">
      <span>ONE SOURCE / PLATFORM VARIANTS</span>
      <i />
      <strong>{{ props.campaign.content.contentHash.slice(0, 16) }}</strong>
      <i />
      <span>人工批准前可持续修订</span>
    </div>

    <div class="content-workbench-grid">
      <Tabs v-model="activeTab" class="content-tabs">
        <TabsList aria-label="Campaign 内容产物">
          <TabsTrigger value="brief">
            <PanelsTopLeft :size="15" />Brief
          </TabsTrigger>
          <TabsTrigger value="script">
            <FileText :size="15" />脚本
          </TabsTrigger>
          <TabsTrigger value="recording-script">
            <FileText :size="15" />真人提词
          </TabsTrigger>
          <TabsTrigger value="storyboard">
            <Layers3 :size="15" />分镜
          </TabsTrigger>
          <TabsTrigger value="video">
            <Film :size="15" />视频预览
          </TabsTrigger>
          <TabsTrigger value="platforms">
            <CircleDotDashed :size="15" />平台包
          </TabsTrigger>
          <TabsTrigger value="measurements">
            复盘
          </TabsTrigger>
        </TabsList>

        <TabsContent value="brief">
          <ProductionAdoption :campaign="props.campaign" @changed="emit('changed')" />
          <ContentDocumentPanel :document="props.campaign.content.brief" />
        </TabsContent>
        <TabsContent value="script">
          <ContentDocumentPanel :document="props.campaign.content.script" />
        </TabsContent>
        <TabsContent value="recording-script" force-mount :style="{ display: activeTab === 'recording-script' ? undefined : 'none' }">
          <RecordingScriptPreview :document="props.campaign.content.script" :campaign="props.campaign" @changed="emit('changed')" />
        </TabsContent>
        <TabsContent value="storyboard">
          <ContentDocumentPanel :document="props.campaign.content.storyboard" />
        </TabsContent>
        <TabsContent value="video">
          <VideoProductionHandoff :campaign="props.campaign" />
          <MasterReceiptImport :campaign-id="props.campaign.id" @changed="emit('changed')" />
          <ContentVideoPanel :campaign="props.campaign" @changed="emit('changed')" />
        </TabsContent>
        <TabsContent value="measurements">
          <CampaignMeasurements :campaign="props.campaign" @changed="emit('changed')" />
        </TabsContent>
        <TabsContent value="platforms">
          <ContentPlatformPanel :campaign="props.campaign" />
        </TabsContent>
      </Tabs>

      <SourceRevisionRail :campaign="props.campaign" />
    </div>
  </div>

  <section v-else class="content-source-empty">
    <span>NO CONTENT SOURCE</span>
    <h1>{{ props.campaign.title }}</h1>
    <p>采用一份制作稿，开始脚本、分镜和视频制作。</p>
    <ProductionAdoption :campaign="props.campaign" @changed="emit('changed')" />
    <MasterReceiptImport :campaign-id="props.campaign.id" @changed="emit('changed')" />
    <NuxtLink to="/">
      返回项目队列
    </NuxtLink>
  </section>
</template>

<style scoped>
.campaign-content-workbench {
  width: min(1540px, 100%);
  margin: 0 auto;
}

.content-workbench-head {
  padding: clamp(24px, 4vw, 48px) 0 24px;
}

.content-head-nav,
.content-head-status,
.content-head-main > a {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--ink-soft);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.65rem;
  letter-spacing: 0.07em;
}

.content-back-link,
.content-head-main > a {
  color: var(--interactive);
}

.content-head-main {
  display: grid;
  align-items: end;
  gap: 40px;
  margin-top: 28px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.content-head-status {
  flex-wrap: wrap;
}

.content-head-main h1 {
  max-width: 1040px;
  margin: 18px 0 0;
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: clamp(2.3rem, 5.4vw, 5.6rem);
  letter-spacing: -0.055em;
  line-height: 0.98;
}

.content-head-main p {
  max-width: 850px;
  margin: 15px 0 0;
  color: var(--ink-soft);
  font-size: 0.82rem;
  line-height: 1.75;
}

.source-tape {
  display: grid;
  align-items: center;
  gap: 12px;
  min-height: 38px;
  padding: 0 14px;
  border: 1px solid var(--line-strong);
  color: var(--ink-soft);
  background: var(--panel-background);
  grid-template-columns: auto 1fr auto 1fr auto;
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.6rem;
  letter-spacing: 0.08em;
}

.source-tape i {
  height: 1px;
  background: var(--line-strong);
}

.source-tape strong {
  color: var(--warning);
}

.content-workbench-grid {
  display: grid;
  align-items: start;
  gap: 18px;
  margin-top: 18px;
  grid-template-columns: minmax(0, 1fr) 270px;
}

.content-tabs {
  min-width: 0;
}

.content-tabs :deep(.ui-tabs-list) {
  display: grid;
  width: 100%;
  height: auto;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: 0;
  background: var(--control-background);
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.content-tabs :deep(.ui-tabs-trigger) {
  display: flex;
  min-height: 52px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border-right: 1px solid var(--line);
  border-radius: 0;
  color: var(--ink-soft);
  background: transparent;
  font-size: 0.74rem;
}

.content-tabs :deep(.ui-tabs-trigger:last-child) {
  border-right: 0;
}

.content-tabs :deep(.ui-tabs-trigger[data-state='active']) {
  color: var(--warning-foreground);
  background: var(--warning);
  box-shadow: none;
}

.content-tabs :deep(.ui-tabs-content) {
  margin-top: 12px;
}

.content-source-empty {
  max-width: 760px;
  padding: 10vh 0;
}

.content-source-empty > span {
  color: var(--warning);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 0.68rem;
}

.content-source-empty h1 {
  margin: 18px 0;
  font-family: 'Iowan Old Style', 'Songti SC', serif;
  font-size: clamp(2.5rem, 6vw, 5rem);
}

.content-source-empty p {
  color: var(--ink-soft);
  line-height: 1.8;
}

.content-source-empty a {
  display: inline-block;
  margin-top: 18px;
  color: var(--interactive);
}

@media (max-width: 1050px) {
  .content-workbench-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .content-workbench-grid :deep(.source-revision-rail) {
    position: static;
  }
}

@media (max-width: 760px) {
  .content-head-main {
    align-items: start;
    grid-template-columns: 1fr;
  }

  .source-tape {
    grid-template-columns: 1fr auto;
  }

  .source-tape i,
  .source-tape > span:last-child {
    display: none;
  }

  .content-tabs :deep(.ui-tabs-list) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
