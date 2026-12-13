<script setup lang="ts">
import type {
  Campaign,
  CampaignStage,
  PlatformId,
  Publication,
  StudioReceipt,
} from '@yunyoujun/studio-core'
import {
  ArrowUpRight,
  CheckCircle2,
  FileVideo2,
  Link2,
  MessageSquarePlus,
  PanelsTopLeft,
  Save,
  Sparkles,
} from '@lucide/vue'
import {
  CAMPAIGN_EXECUTION_STAGES,
  CAMPAIGN_STAGE_LABELS,
  getCampaignProgress,
  isPublicationApprovedForPublish,
  PUBLICATION_STATUS_LABELS,
} from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { NuxtLink } from '#components'
import { computed, shallowRef, useRoute, useRuntimeConfig, watch } from '#imports'
import { CAMPAIGN_STAGE_BADGE_VARIANTS, PUBLICATION_STATUS_BADGE_VARIANTS } from '../constants/statuses'
import { getApiErrorMessage } from '../utils/api-errors'
import LocalCodexCampaignPanel from './codex/LocalCodexCampaignPanel.vue'
import PlatformLabel from './PlatformLabel.vue'
import CampaignMeasurements from './publications/CampaignMeasurements.vue'
import RecordingTakeWorkspace from './recordings/RecordingTakeWorkspace.vue'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { Input } from './ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Textarea } from './ui/textarea'

interface Props {
  campaign: Campaign
  receipts: StudioReceipt[]
}

interface Emits {
  (event: 'changed'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const runtimeConfig = useRuntimeConfig()
const route = useRoute()

const stage = shallowRef<CampaignStage>(props.campaign.stage)
const nextAction = shallowRef(props.campaign.nextAction)
const publicationDialogOpen = shallowRef(false)
const feedbackDialogOpen = shallowRef(false)
const selectedPlatform = shallowRef<PlatformId>('bilibili')
const publicationUrl = shallowRef('')
const publicationContentId = shallowRef('')
const feedback = shallowRef('')
const pending = shallowRef(false)
const workspaceError = shallowRef('')
const publicationError = shallowRef('')
const feedbackError = shallowRef('')
const saveStatusMessage = shallowRef('')

const campaignReceipts = computed(() => props.receipts.filter(receipt => receipt.campaignId === props.campaign.id))
const isExecutionCampaign = computed(() => CAMPAIGN_EXECUTION_STAGES.includes(props.campaign.stage))
const stageBadgeVariant = computed(() => CAMPAIGN_STAGE_BADGE_VARIANTS[props.campaign.stage])
const localCodexEnabled = computed(() => runtimeConfig.public.studioLocalCodexEnabled === true)

watch(() => props.campaign, (campaign) => {
  stage.value = campaign.stage
  nextAction.value = campaign.nextAction
  workspaceError.value = ''
}, { deep: false })

function selectStage(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as CampaignStage
  if (CAMPAIGN_EXECUTION_STAGES.includes(value))
    stage.value = value
}

async function saveProgress(): Promise<void> {
  pending.value = true
  workspaceError.value = ''
  saveStatusMessage.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}`, {
      body: {
        expectedRevision: props.campaign.revision,
        nextAction: nextAction.value,
        stage: stage.value,
      },
      method: 'PATCH',
    })
    saveStatusMessage.value = '推进状态已保存。'
    emit('changed')
  }
  catch (error) {
    workspaceError.value = getApiErrorMessage(error)
  }
  finally {
    pending.value = false
  }
}

function openPublication(platform: PlatformId): void {
  const publication = props.campaign.publications.find(item => item.platform === platform)
  if (!publication || !canRecordPublication(publication))
    return
  publicationError.value = ''
  selectedPlatform.value = platform
  publicationUrl.value = publication?.url ?? ''
  publicationContentId.value = publication?.contentId ?? ''
  publicationDialogOpen.value = true
}

function openFeedbackDialog(): void {
  feedbackError.value = ''
  feedbackDialogOpen.value = true
}

function canRecordPublication(publication: Publication): boolean {
  return publication.status === 'published'
    || isPublicationApprovedForPublish(props.campaign, publication.platform).approved
}

async function savePublication(): Promise<void> {
  pending.value = true
  publicationError.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/publications/${selectedPlatform.value}`, {
      body: {
        ...(publicationContentId.value ? { contentId: publicationContentId.value } : {}),
        expectedRevision: props.campaign.revision,
        publishedAt: new Date().toISOString(),
        url: publicationUrl.value,
      },
      method: 'PATCH',
    })
    publicationDialogOpen.value = false
    emit('changed')
  }
  catch (error) {
    publicationError.value = getApiErrorMessage(error)
  }
  finally {
    pending.value = false
  }
}

async function saveFeedback(): Promise<void> {
  pending.value = true
  feedbackError.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/feedback`, {
      body: { summary: feedback.value },
      method: 'POST',
    })
    feedback.value = ''
    feedbackDialogOpen.value = false
    emit('changed')
  }
  catch (error) {
    feedbackError.value = getApiErrorMessage(error)
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <article class="campaign-workspace" :data-campaign-stage="props.campaign.stage">
    <header class="workspace-head">
      <div>
        <div class="workspace-meta">
          <Badge :variant="stageBadgeVariant">
            {{ CAMPAIGN_STAGE_LABELS[props.campaign.stage] }}
          </Badge>
          <span>REV {{ String(props.campaign.revision).padStart(2, '0') }}</span>
          <span>{{ getCampaignProgress(props.campaign.stage) }}%</span>
        </div>
        <h2>{{ props.campaign.title }}</h2>
        <p>{{ props.campaign.summary }}</p>
      </div>
      <div class="workspace-project-actions">
        <NuxtLink v-if="props.campaign.projectId" class="workspace-project-link focus-ring" :to="{ path: '/review', query: { project: props.campaign.projectId } }">
          项目审片
          <FileVideo2 :size="15" />
        </NuxtLink>
        <NuxtLink class="workspace-project-link focus-ring" :to="`/campaigns/${props.campaign.id}?tab=recording-script`">
          真人提词
          <MessageSquarePlus :size="15" />
        </NuxtLink>
        <NuxtLink class="workspace-project-link focus-ring" :to="`/campaigns/${props.campaign.id}`">
          内容工作台
          <PanelsTopLeft :size="15" />
        </NuxtLink>
        <a class="workspace-project-link focus-ring" :href="props.campaign.projectUrl" rel="noreferrer" target="_blank">
          项目仓库
          <ArrowUpRight :size="16" />
        </a>
      </div>
    </header>

    <div class="workspace-progress" :style="{ '--progress': `${getCampaignProgress(props.campaign.stage)}%` }" />

    <Tabs :default-value="localCodexEnabled && route.query.tab === 'codex' ? 'codex' : 'overview'">
      <TabsList aria-label="项目详情">
        <TabsTrigger value="overview">
          推进
        </TabsTrigger>
        <TabsTrigger value="publications">
          发布 {{ props.campaign.publications.length + (props.campaign.channelSchedule ? 1 : 0) }}
        </TabsTrigger>
        <TabsTrigger value="assets">
          素材 {{ props.campaign.assets.length }}
        </TabsTrigger>
        <TabsTrigger value="recordings">
          录制 {{ props.campaign.recording?.takes.length ?? 0 }}
        </TabsTrigger>
        <TabsTrigger value="measurements">
          复盘
        </TabsTrigger>
        <TabsTrigger value="receipts">
          回执 {{ campaignReceipts.length }}
        </TabsTrigger>
        <TabsTrigger v-if="localCodexEnabled" value="codex">
          Codex
        </TabsTrigger>
      </TabsList>

      <TabsContent value="overview">
        <div class="advance-panel">
          <div v-if="isExecutionCampaign" class="advance-control">
            <label>
              <span>当前阶段</span>
              <select class="ui-select focus-ring" :value="stage" @change="selectStage">
                <option v-for="option in CAMPAIGN_EXECUTION_STAGES" :key="option" :value="option">
                  {{ CAMPAIGN_STAGE_LABELS[option] }}
                </option>
              </select>
            </label>
            <label class="next-action-field">
              <span>唯一下一步</span>
              <Input v-model="nextAction" maxlength="240" />
            </label>
            <Button :disabled="pending" @click="saveProgress">
              <Save :size="16" />
              {{ pending ? '正在保存…' : '保存推进' }}
            </Button>
          </div>

          <div v-else class="workspace-empty">
            这条宣传企划已经结束或归档；历史内容和执行回执仍可查阅。
          </div>

          <p v-if="saveStatusMessage" class="workspace-save-status" role="status">
            {{ saveStatusMessage }}
          </p>

          <div class="studio-loop">
            <div>
              <Sparkles :size="18" />
              <span>真实使用后发现流程摩擦？直接记成 Studio 改进回执。</span>
            </div>
            <Button variant="outline" size="sm" @click="openFeedbackDialog">
              <MessageSquarePlus :size="15" />
              记录改进项
            </Button>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="publications">
        <div class="publication-grid">
          <article v-for="publication in props.campaign.publications" :key="publication.platform">
            <div>
              <PlatformLabel :platform="publication.platform" />
              <Badge :variant="PUBLICATION_STATUS_BADGE_VARIANTS[publication.status]">
                {{ PUBLICATION_STATUS_LABELS[publication.status] }}
              </Badge>
            </div>
            <p v-if="publication.status === 'scheduled'">
              {{ publication.scheduledAt }} · 仅供查阅
            </p>
            <a v-else-if="publication.url" :href="publication.url" rel="noreferrer" target="_blank">
              <Link2 :size="15" />
              {{ publication.url }}
            </a>
            <p v-else-if="canRecordPublication(publication)">
              人工发布完成后，在这里登记平台 URL 与内容 ID。
            </p>
            <p v-else>
              需要有效的人工批准后才能登记发布结果。
            </p>
            <Button v-if="publication.status !== 'scheduled'" :disabled="!canRecordPublication(publication)" size="sm" :variant="publication.url ? 'outline' : 'default'" @click="openPublication(publication.platform)">
              <CheckCircle2 :size="15" />
              {{ publication.url ? '更新回执' : '登记发布' }}
            </Button>
          </article>
          <article v-if="props.campaign.channelSchedule">
            <div>
              <strong>微信视频号</strong><Badge variant="muted">
                历史排期
              </Badge>
            </div>
            <p>{{ props.campaign.channelSchedule.scheduledAt }} · 仅供查阅</p>
          </article>
        </div>
      </TabsContent>

      <TabsContent value="assets">
        <div v-if="props.campaign.assets.length" class="workspace-assets">
          <article v-for="asset in props.campaign.assets" :key="asset.assetId">
            <FileVideo2 :size="18" />
            <div><strong>{{ asset.label }}</strong><span>{{ asset.assetId }}</span></div>
            <Badge :variant="asset.sha256 ? 'success' : 'muted'">
              {{ asset.sha256 ? '完整性已固定' : '等待哈希' }}
            </Badge>
          </article>
        </div>
        <div v-else class="workspace-empty">
          尚未关联 Drive 素材；录制完成后只保存 asset ID 与 SHA-256。
        </div>
      </TabsContent>

      <TabsContent value="recordings">
        <RecordingTakeWorkspace :campaign="props.campaign" @changed="emit('changed')" />
      </TabsContent>

      <TabsContent value="measurements">
        <CampaignMeasurements :campaign="props.campaign" @changed="emit('changed')" />
      </TabsContent>

      <TabsContent value="receipts">
        <div v-if="campaignReceipts.length" class="workspace-receipts">
          <article v-for="receipt in campaignReceipts" :key="receipt.id">
            <span>{{ receipt.kind }}</span>
            <strong>{{ receipt.summary }}</strong>
            <time>{{ new Date(receipt.createdAt).toLocaleString('zh-CN') }}</time>
          </article>
        </div>
        <div v-else class="workspace-empty">
          这个项目还没有执行回执。
        </div>
      </TabsContent>

      <TabsContent v-if="localCodexEnabled" value="codex">
        <LocalCodexCampaignPanel :campaign="props.campaign" />
      </TabsContent>
    </Tabs>

    <p v-if="workspaceError" class="form-error workspace-error" role="alert">
      {{ workspaceError }}
    </p>
  </article>

  <Dialog v-model:open="publicationDialogOpen">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>登记 <PlatformLabel :platform="selectedPlatform" /> 发布结果</DialogTitle>
        <DialogDescription>URL 是发布回执的主锚点；Studio 不保存平台账号凭据。</DialogDescription>
      </DialogHeader>
      <form class="studio-form" @submit.prevent="savePublication">
        <label><span>发布 URL</span><Input v-model="publicationUrl" required type="url" placeholder="https://..." /></label>
        <label><span>平台内容 ID（可选）</span><Input v-model="publicationContentId" maxlength="160" /></label>
        <p v-if="publicationError" class="form-error" role="alert">
          {{ publicationError }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="pending" @click="publicationDialogOpen = false">
            取消
          </Button>
          <Button type="submit" :disabled="pending">
            <Link2 :size="15" />{{ pending ? '正在保存…' : '保存回执' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>

  <Dialog v-model:open="feedbackDialogOpen">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>记录 Studio 改进项</DialogTitle>
        <DialogDescription>只描述这次真实操作中卡住、重复或不可信的一处；它会进入回执流等待处理。</DialogDescription>
      </DialogHeader>
      <form class="studio-form" @submit.prevent="saveFeedback">
        <label><span>流程摩擦</span><Textarea v-model="feedback" required maxlength="600" rows="5" placeholder="例如：发布包生成后，平台标题字数还需要手工重新检查。" /></label>
        <p v-if="feedbackError" class="form-error" role="alert">
          {{ feedbackError }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="pending" @click="feedbackDialogOpen = false">
            取消
          </Button>
          <Button type="submit" variant="warning" :disabled="pending">
            <MessageSquarePlus :size="15" />{{ pending ? '正在保存…' : '记入改进回执' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.workspace-save-status {
  margin: 0;
  color: var(--success);
  font-size: var(--text-xs);
}
</style>
