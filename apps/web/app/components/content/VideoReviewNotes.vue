<script setup lang="ts">
import type { Campaign, CampaignVideoPreview } from '@yunyoujun/studio-core'
import { isReviewNoteCurrent } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef } from 'vue'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Textarea } from '../ui/textarea'

const props = defineProps<{ campaign: Campaign, preview: CampaignVideoPreview, timeMs: number }>()
const emit = defineEmits<{ changed: [], seek: [timeMs: number] }>()
const text = shallowRef('')
const { pending, errorMessage, run } = useWorkbenchMutation()
const asset = computed(() => props.campaign.assets.find(item => item.assetId === props.preview.assetId))
const notes = computed(() => (props.campaign.reviewNotes ?? []).filter(item => item.previewId === props.preview.id).map(note => ({ ...note, current: isReviewNoteCurrent(props.campaign, note) })))
const timecode = (ms: number) => `${Math.floor(ms / 60000).toString().padStart(2, '0')}:${((ms % 60000) / 1000).toFixed(1).padStart(4, '0')}`

async function add() {
  if (!asset.value?.sha256 || !text.value.trim())
    return
  const result = await run(() => $fetch(`/api/campaigns/${encodeURIComponent(props.campaign.id)}/review-notes`, {
    method: 'POST',
    body: { expectedRevision: props.campaign.revision, assetId: asset.value!.assetId, sha256: asset.value!.sha256, previewId: props.preview.id, sourceRevision: props.campaign.content!.sourceRevision, timeMs: Math.round(props.timeMs), text: text.value },
  }))
  if (result) {
    text.value = ''
    emit('changed')
  }
}

async function resolve(id: string, resolved: boolean) {
  const result = await run(() => $fetch(`/api/campaigns/${encodeURIComponent(props.campaign.id)}/review-notes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { expectedRevision: props.campaign.revision, resolved } }))
  if (result)
    emit('changed')
}
</script>

<template>
  <section class="control-panel review-notes">
    <h3>审片意见 · {{ preview.aspectRatio }}</h3>
    <form v-if="asset?.sha256 && preview.status !== 'draft'" @submit.prevent="add">
      <label>当前 {{ timecode(timeMs) }}<Textarea v-model="text" required maxlength="2000" placeholder="在播放器定位后记录修改意见" :disabled="pending" /></label>
      <Button :disabled="pending || !text.trim() || timeMs >= preview.durationMs">
        记录该时间点
      </Button>
    </form>
    <p v-else>
      此视频尚未确认适用于当前制作稿，请先导入对应母版。
    </p>
    <p v-if="errorMessage" role="alert">
      {{ errorMessage }}
    </p>
    <article v-for="note in notes" :key="note.id">
      <div>
        <Button variant="ghost" size="sm" :disabled="!note.current" @click="emit('seek', note.timeMs)">
          {{ timecode(note.timeMs) }}
        </Button> · {{ note.current ? '当前版本' : `历史版本 ${note.sourceRevision}` }} · {{ note.resolvedAt ? '已处理' : '待处理' }}
      </div>
      <p>{{ note.text }}</p>
      <Button variant="outline" size="sm" :disabled="pending" @click="resolve(note.id, !note.resolvedAt)">
        {{ note.resolvedAt ? '重新打开' : '标记已处理' }}
      </Button>
    </article>
    <p v-if="!notes.length">
      暂无审片意见。
    </p>
  </section>
</template>

<style scoped>
.review-notes, .review-notes form, .review-notes label { display: grid; gap: 12px; }
.review-notes article { padding: 14px 0; border-top: 1px solid var(--line); }
.review-notes article p { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
