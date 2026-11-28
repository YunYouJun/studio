<script setup lang="ts">
import type { Campaign, Publication } from '@yunyoujun/studio-core'
import type { PublicationAdapterAvailability } from '../../../shared/publication-adapters'
import { ArrowUpRight, CheckCircle2, Eye, FilePenLine, Send, ShieldCheck, TriangleAlert } from '@lucide/vue'
import {
  getPublicationQueueBlockers,
  getPublicationWaveIndex,
  PLATFORM_LABELS,
  PUBLICATION_STATUS_LABELS,
} from '@yunyoujun/studio-core'
import { computed } from '#imports'
import { PUBLICATION_STATUS_BADGE_VARIANTS } from '../../constants/statuses'
import PlatformLabel from '../PlatformLabel.vue'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import PublicationCoverActions from './PublicationCoverActions.vue'

interface Props {
  adapter?: PublicationAdapterAvailability
  campaign: Campaign
  coverEditorOrigin: string
  publication: Publication
  selected: boolean
}

interface Emits {
  dispatch: []
  reconcile: []
  prepare: []
  preview: []
  select: [selected: boolean]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const waveIndex = computed(() => getPublicationWaveIndex(props.campaign, props.publication.platform))
const queueBlockers = computed(() => getPublicationQueueBlockers(props.campaign, props.publication.platform))
const canSelect = computed(() => (
  (props.publication.status === 'ready' || (props.publication.status === 'published' && Boolean(props.publication.reconciliation) && !props.publication.reconciliation?.archiveId))
  && Boolean(props.publication.pack)
  && queueBlockers.value.length === 0
))
const selectDisabledReason = computed(() => {
  if (!props.publication.pack)
    return '请先准备当前平台发布包'
  if (queueBlockers.value.length > 0)
    return `需等待 ${queueBlockers.value.map(platform => PLATFORM_LABELS[platform]).join(' / ')} 发布后才可勾选归档`
  if (props.publication.status !== 'ready' && !(props.publication.status === 'published' && props.publication.reconciliation && !props.publication.reconciliation.archiveId))
    return '仅待审批或待补归档的发布包可勾选'
  return ''
})
const canDispatch = computed(() => (props.publication.platform === 'x' || (props.publication.platform === 'bilibili' && props.publication.pack?.format === 'video'))
  && (props.publication.status === 'ready' || (props.publication.status === 'publishing' && props.publication.dispatch?.attemptId.startsWith('browser-')))
  && Boolean(props.publication.pack)
  && queueBlockers.value.length === 0
  && Boolean(props.adapter?.configured || props.adapter?.browserHandoff))
const statusBadgeVariant = computed(() => PUBLICATION_STATUS_BADGE_VARIANTS[props.publication.status])
const approvalExpiry = computed(() => {
  if (!props.publication.approval)
    return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(props.publication.approval.expiresAt))
})
</script>

<template>
  <article class="publication-approval-card" :data-status="props.publication.status">
    <header>
      <div>
        <span class="platform-badge"><PlatformLabel :platform="props.publication.platform" /></span>
        <Badge v-if="waveIndex >= 0" variant="muted">
          WAVE {{ String(waveIndex + 1).padStart(2, '0') }}
        </Badge>
        <Badge v-else variant="muted">
          候选渠道
        </Badge>
        <Badge :variant="statusBadgeVariant">
          {{ PUBLICATION_STATUS_LABELS[props.publication.status] }}
        </Badge>
      </div>
      <Checkbox
        :model-value="canSelect ? props.selected : false"
        :disabled="!canSelect"
        :title="canSelect ? `选择归档 ${PLATFORM_LABELS[props.publication.platform]}` : selectDisabledReason"
        :aria-label="canSelect ? `选择归档 ${PLATFORM_LABELS[props.publication.platform]}` : `${PLATFORM_LABELS[props.publication.platform]}（${selectDisabledReason}）`"
        @update:model-value="value => canSelect && emit('select', value === true)"
      />
    </header>

    <div v-if="props.publication.pack" class="publication-pack-preview">
      <span class="utility-label">Pack / {{ props.publication.pack.contentHash.slice(0, 10) }}</span>
      <h3>{{ props.publication.pack.title }}</h3>
      <p>{{ props.publication.pack.summary }}</p>
      <div class="publication-pack-tags">
        <span v-for="tag in props.publication.pack.tags" :key="tag">#{{ tag }}</span>
      </div>
      <small>绑定 {{ props.publication.pack.assetIds.length }} 项素材 · 来源 REV {{ props.publication.pack.sourceRevision }} · 当前 REV {{ props.campaign.revision }}</small>
      <small v-if="queueBlockers.length" class="publication-blocker">
        <TriangleAlert :size="12" />等待 {{ queueBlockers.map(platform => PLATFORM_LABELS[platform]).join(' / ') }} 发布后解锁批准
      </small>
    </div>
    <div v-else class="publication-pack-empty">
      <FilePenLine :size="22" />
      <p>尚未准备平台标题、正文、封面文案与素材绑定。</p>
    </div>

    <div v-if="props.publication.approval" class="approval-seal">
      <ShieldCheck :size="18" />
      <div>
        <strong>人工批准已记录</strong>
        <span>{{ props.publication.approval.approvalId.slice(0, 22) }} · {{ approvalExpiry }} 到期</span>
      </div>
    </div>

    <div v-if="props.publication.dispatch" class="approval-seal dispatch-seal" :data-state="props.publication.dispatch.state">
      <ShieldCheck v-if="props.publication.dispatch.state === 'succeeded'" :size="18" />
      <TriangleAlert v-else-if="props.publication.dispatch.state === 'failed' || props.publication.dispatch.state === 'unknown'" :size="18" />
      <Send v-else :size="18" />
      <div>
        <strong>{{ props.publication.dispatch.state === 'in_progress' ? 'Adapter 正在发布' : props.publication.dispatch.state === 'unknown' ? '发布结果待人工核对' : props.publication.dispatch.state === 'failed' ? 'Adapter 发布失败' : 'Adapter 回执已写回' }}</strong>
        <span>{{ props.publication.dispatch.errorMessage || props.publication.dispatch.attemptId }}</span>
      </div>
    </div>

    <p v-if="props.publication.reconciliation" class="publication-locked-hint">
      {{ props.publication.reconciliation.archiveId ? '已发布 · 已归档' : '已发布 · 待补归档，无需再次投稿' }}
    </p>

    <PublicationCoverActions
      :editor-origin="props.coverEditorOrigin"
      :project-ref="props.publication.pack?.coverProjectRef"
      :platform="props.publication.platform"
    />

    <div class="publication-card-actions">
      <Button v-if="props.publication.pack" size="sm" variant="ghost" @click="emit('preview')">
        <Eye :size="15" />模拟预览
      </Button>
      <Button
        v-if="canDispatch"
        size="sm"
        :title="props.adapter?.detail"
        @click="emit('dispatch')"
      >
        <Send :size="15" />{{ props.publication.status === 'publishing' ? '继续核对发布结果' : props.adapter?.configured ? '最终确认并发布' : '最终确认并接力' }}
      </Button>
      <Button v-if="props.publication.platform === 'bilibili' && props.publication.pack?.format === 'video' && !props.publication.url" size="sm" variant="outline" @click="emit('reconcile')">
        登记已发布视频
      </Button>
      <a v-if="props.publication.url" class="publication-link" :href="props.publication.url" rel="noreferrer" target="_blank">
        查看已发布内容 <ArrowUpRight :size="15" />
      </a>
      <Button v-else-if="props.publication.status === 'publishing'" size="sm" variant="outline" disabled>
        <Send :size="15" />等待 Adapter 结果
      </Button>
      <Button v-else size="sm" :variant="props.publication.pack ? 'outline' : 'default'" @click="emit('prepare')">
        <CheckCircle2 :size="15" />{{ props.publication.pack ? '快速编辑' : '准备发布包' }}
      </Button>
    </div>
    <small v-if="props.publication.url" class="publication-locked-hint">
      已登记内容不可改写；需要修订时请新建后续 Campaign。
    </small>
  </article>
</template>

<style scoped>
.publication-card-actions {
  display: flex;
  align-self: end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
}

.publication-card-actions :deep(.ui-button),
.publication-card-actions > .publication-link {
  flex: 1;
  justify-content: center;
}

.publication-locked-hint {
  color: var(--ink-faint);
  font-size: var(--text-xs);
  line-height: 1.5;
  text-align: right;
}
</style>
