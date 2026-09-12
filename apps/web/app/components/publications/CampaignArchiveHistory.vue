<script setup lang="ts">
import type { CampaignArchiveRecord, CampaignArchiveTombstone } from '@yunyoujun/studio-core'
import { ChevronRight, Download, RefreshCw, Trash2 } from '@lucide/vue'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { ARCHIVE_STATUS_LABELS } from '#shared/campaign-archive-review'
import { Button } from '../ui/button'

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

function platformNames(archive: CampaignArchiveRecord): string {
  return archive.deliverables.map(item => item.platform ? PLATFORM_LABELS[item.platform] : '群文案').join(' · ')
}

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
  <details v-if="archives.length || tombstones?.length" class="archive-history">
    <summary>其他送审版本 <span>{{ archives.length }} 个版本</span></summary>
    <div class="archive-history-list">
      <div v-for="archive in archives" :key="archive.archiveId" class="archive-history-line">
        <button class="archive-history-row" :aria-pressed="props.selectedArchiveId === archive.archiveId" type="button" @click="emit('select', archive)">
          <span><strong>{{ platformNames(archive) }}</strong><small>{{ archive.archiveVersion }} · {{ ARCHIVE_STATUS_LABELS[archive.status] }}</small></span>
          <ChevronRight :size="16" />
        </button>
        <Button :disabled="zipDisabled(archive.archiveId)" :aria-label="`下载 ${archive.archiveVersion} 归档 ZIP`" type="button" variant="ghost" @click="emit('download', archive)">
          <RefreshCw v-if="props.downloads?.[archive.archiveId]?.status === 'failed'" :size="15" /><Download v-else :size="15" />
          {{ props.downloads?.[archive.archiveId]?.errorCode === 'QUOTA_EXCEEDED' ? 'ZIP 超限' : props.downloads?.[archive.archiveId]?.status === 'failed' ? '重试 ZIP' : zipDisabled(archive.archiveId) ? '生成中' : 'ZIP' }}
        </Button>
        <Button v-if="cleanupEligible(archive)" :disabled="props.cleanups?.[archive.archiveId]?.status === 'cleaning'" :aria-label="`清理 ${archive.archiveVersion} 归档`" type="button" variant="ghost" @click="emit('cleanup', archive)">
          <Trash2 :size="15" />
        </Button>
      </div>
    </div>
    <details v-if="props.tombstones?.length">
      <summary>已清理 {{ props.tombstones.length }} 个版本</summary>
      <p v-for="tombstone in props.tombstones" :key="tombstone.archiveId" class="archive-tombstone">
        {{ tombstone.archiveVersion }} · {{ tombstone.deletedAt }}
      </p>
    </details>
  </details>
</template>

<style scoped>
.archive-history { margin-top: 16px; border-top: 1px solid var(--line); color: var(--ink-soft); font-size: 12px; }
.archive-history summary { padding: 16px 0 4px; cursor: pointer; }
.archive-history summary > span { margin-left: 8px; color: var(--ink-faint); }
.archive-history-list { display: grid; gap: 6px; padding-top: 12px; }
.archive-history-line { display: flex; align-items: center; gap: 8px; }
.archive-history-row { flex: 1; display: flex; align-items: center; justify-content: space-between; min-width: 0; gap: 12px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 6px; color: var(--ink); background: transparent; font: inherit; text-align: left; cursor: pointer; }
.archive-history-row > span { display: grid; gap: 5px; }
.archive-history-row strong { font-size: 13px; }
.archive-history-row small { font-size: 12px; color: var(--ink-soft); }
.archive-history-row[aria-pressed='true'] { border-color: var(--interactive); background: var(--selection-background); }
.archive-history-row:hover { border-color: var(--interactive); }
.archive-tombstone { font-size: 12px; }
</style>
