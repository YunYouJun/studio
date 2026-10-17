<script setup lang="ts">
import type { Campaign, CampaignContentDocument } from '@yunyoujun/studio-core'
import type { TeleprompterSegment } from '../../../shared/teleprompter-types'
import { computed, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRuntimeConfig } from '#imports'
import { extractAuthorBeats } from '../../utils/recording-script'
import RecordingArchiveAction from './RecordingArchiveAction.vue'
import RecordingScriptDetails from './RecordingScriptDetails.vue'
import TeleprompterWorkspace from './TeleprompterWorkspace.vue'

const props = defineProps<{ document: CampaignContentDocument, draft?: boolean, campaign?: Campaign }>()
const emit = defineEmits<{ changed: [] }>()
const runtime = useRuntimeConfig()
const pending = shallowRef(false)
const archiving = shallowRef<string[]>([])
const segments = computed<TeleprompterSegment[]>(() => extractAuthorBeats(props.document.markdown).map((beat, index) => ({
  id: `author-${index}`,
  role: 'author',
  chapter: '真人口播',
  title: beat.title.replace(/^Beat\s+\d+\s*[—–-]\s*/u, '').replace(/\s*[/／]\s*作者\s*$/u, ''),
  paragraphs: [beat.text],
  hint: '按自己的节奏读，段落间自然停顿。读完留 3 秒安静，再结束录音。',
})))
const source = computed(() => ({
  label: `${props.document.label} · ${props.draft ? '本地草稿' : `制作稿 ${props.document.sourceRevision}`}`,
  revision: props.document.sourceRevision,
  contentHash: props.document.contentHash,
  artifactRef: props.document.artifactRef,
  campaignId: props.draft ? undefined : props.campaign?.id,
}))

function archivePending(id: string, value: boolean): void {
  archiving.value = value ? [...new Set([...archiving.value, id])] : archiving.value.filter(item => item !== id)
}

function canLeave(): boolean {
  // Native confirmation also covers route changes initiated outside this component.
  // eslint-disable-next-line no-alert
  return (!pending.value && !archiving.value.length) || window.confirm('此页还有正在录制、未缓存或正在归档的录音。请先保存原件并等待归档完成，确定离开？')
}
onBeforeRouteLeave(canLeave)
// Query-only Campaign tab switches keep this component mounted.
onBeforeRouteUpdate((to, from) => to.path === from.path || canLeave())
</script>

<template>
  <section class="recording-script" aria-label="真人录音提词">
    <TeleprompterWorkspace :segments="segments" :source="source" :denoise-enabled="runtime.public.studioLocalCodexEnabled" @pending-change="pending = $event">
      <template v-if="props.campaign && !props.draft && !runtime.public.studioLocalCodexEnabled" #recording-actions="{ recording }">
        <RecordingArchiveAction :recording="recording" :campaign="props.campaign" @changed="emit('changed')" @pending-change="archivePending(recording.id, $event)" />
      </template>
    </TeleprompterWorkspace>
    <p v-if="props.draft || runtime.public.studioLocalCodexEnabled" class="recording-local-note">
      本地试录：先下载音频与来源记录；归档请使用已配置 Drive 的本期工作台，并核对录音来源版本。
    </p>
    <RecordingScriptDetails :document="props.document" :draft="props.draft" />
  </section>
</template>

<style scoped>
.recording-script { min-width: 0; }
.recording-local-note { color: var(--ylf-c-text-2); font-size: 12px; line-height: 1.7; }
</style>
