<script setup lang="ts">
import type { CampaignArchiveRecord, CampaignArchiveTombstone } from '@yunyoujun/studio-core'
import { ArchiveRestore, ChevronRight, Download, RefreshCw, Trash2 } from '@lucide/vue'
import { computed } from '#imports'
import { Button } from '../ui/button'
import ArchiveOriginals from './ArchiveOriginals.vue'

interface Props {
  archives: CampaignArchiveRecord[]
  downloads?: Record<string, { errorCode?: string, status: 'cleaned' | 'cleaning' | 'failed' | 'pending' | 'ready' | 'running' }>
  cleanups?: Record<string, { status: 'cleaned' | 'cleaning' | 'failed' | 'pending' | 'ready' | 'running' }>
  selectedArchiveId?: string
  tombstones?: CampaignArchiveTombstone[]
}

interface Emits {
  download: [archive: CampaignArchiveRecord]
  cleanup: [archive: CampaignArchiveRecord]
  select: [archive: CampaignArchiveRecord]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const current = computed(() => props.archives[0])
const history = computed(() => props.archives.slice(1))

function zipDisabled(archiveId: string): boolean {
  const download = props.downloads?.[archiveId]
  return download?.errorCode === 'QUOTA_EXCEEDED' || download?.status === 'pending' || download?.status === 'running'
}

function cleanupEligible(archive: CampaignArchiveRecord): boolean {
  const terminalAt = archive.status === 'rejected'
    ? archive.rejection?.rejectedAt
    : archive.status === 'superseded'
      ? archive.supersededAt
      : undefined
  return Boolean(terminalAt && Date.now() - Date.parse(terminalAt) >= 30 * 24 * 60 * 60 * 1000)
}
</script>

<template>
  <section v-if="current" class="archive-history">
    <header>
      <ArchiveRestore :size="16" />
      <div><strong>归档历史</strong><span>当前版本优先，旧版本按需展开</span></div>
    </header>
    <div class="archive-history-line">
      <Button class="archive-history-row" :data-selected="props.selectedArchiveId === current.archiveId" type="button" variant="outline" @click="emit('select', current)">
        <span><strong>{{ current.archiveVersion }}</strong><small>{{ current.status }}</small></span>
        <code>{{ current.manifestHash.slice(0, 12) }}</code><ChevronRight :size="14" />
      </Button>
      <Button :disabled="zipDisabled(current.archiveId)" type="button" variant="outline" @click="emit('download', current)">
        <RefreshCw v-if="props.downloads?.[current.archiveId]?.status === 'failed'" :size="14" />
        <Download v-else :size="14" />
        {{ props.downloads?.[current.archiveId]?.errorCode === 'QUOTA_EXCEEDED' ? 'ZIP 超限' : props.downloads?.[current.archiveId]?.status === 'failed' ? '重试 ZIP' : zipDisabled(current.archiveId) ? '生成中' : '下载 ZIP' }}
      </Button>
      <Button v-if="cleanupEligible(current)" :disabled="props.cleanups?.[current.archiveId]?.status === 'cleaning'" type="button" variant="outline" @click="emit('cleanup', current)">
        <RefreshCw v-if="props.cleanups?.[current.archiveId]?.status === 'cleaning'" :size="14" />
        <Trash2 v-else :size="14" />
        清理
      </Button>
    </div>
    <ArchiveOriginals :key="current.archiveId" :archive="current" />
    <details v-if="history.length">
      <summary>展开 {{ history.length }} 个历史版本</summary>
      <div class="archive-history-list">
        <div v-for="archive in history" :key="archive.archiveId">
          <div class="archive-history-line">
            <Button class="archive-history-row" :data-selected="props.selectedArchiveId === archive.archiveId" type="button" variant="ghost" @click="emit('select', archive)">
              <span><strong>{{ archive.archiveVersion }}</strong><small>{{ archive.status }}</small></span>
              <code>{{ archive.manifestHash.slice(0, 12) }}</code><ChevronRight :size="14" />
            </Button>
            <Button :disabled="zipDisabled(archive.archiveId)" aria-label="下载归档 ZIP" type="button" variant="ghost" @click="emit('download', archive)">
              <RefreshCw v-if="props.downloads?.[archive.archiveId]?.status === 'failed'" :size="14" />
              <Download v-else :size="14" />
            </Button>
            <Button v-if="cleanupEligible(archive)" :disabled="props.cleanups?.[archive.archiveId]?.status === 'cleaning'" type="button" variant="ghost" @click="emit('cleanup', archive)">
              <RefreshCw v-if="props.cleanups?.[archive.archiveId]?.status === 'cleaning'" :size="14" />
              <Trash2 v-else :size="14" />
            </Button>
          </div>
          <ArchiveOriginals :archive="archive" />
        </div>
      </div>
    </details>
    <details v-if="props.tombstones?.length">
      <summary>已清理 {{ props.tombstones.length }} 个归档（仅保留墓碑）</summary>
      <div class="archive-history-list">
        <div v-for="tombstone in props.tombstones" :key="tombstone.archiveId" class="archive-history-row archive-tombstone">
          <span><strong>{{ tombstone.archiveVersion }}</strong><small>{{ tombstone.terminalStatus }} · {{ tombstone.deletedAt }}</small></span>
          <code>{{ tombstone.manifestHash.slice(0, 12) }}</code>
        </div>
      </div>
    </details>
  </section>
</template>

<style scoped>
.archive-history {
  display: grid;
  gap: 9px;
  padding-top: 4px;
  border-top: 1px solid var(--line);
}

.archive-history > header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 10px;
}

.archive-history > header div,
.archive-history-row span {
  display: grid;
  gap: 2px;
  text-align: left;
}

.archive-history > header span,
.archive-history-row small,
.archive-history-row code,
.archive-history summary {
  color: var(--ink-soft);
  font-size: 0.62rem;
}

.archive-history-row {
  flex: 1;
  justify-content: flex-start;
}

.archive-history-line {
  display: flex;
  gap: 6px;
}

.archive-history-row code {
  margin-left: auto;
}

.archive-history-row[data-selected='true'] {
  border-color: var(--signal);
}

.archive-tombstone {
  opacity: 0.7;
  padding: 8px 10px;
}

.archive-history summary {
  padding: 6px 2px;
  cursor: pointer;
}

.archive-history-list {
  display: grid;
  gap: 4px;
}
</style>
