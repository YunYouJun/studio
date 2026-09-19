<script setup lang="ts">
import type { Campaign, PublicationReviewTask } from '@yunyoujun/studio-core'
import { PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { ref } from 'vue'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

const props = defineProps<{ campaign: Campaign, task: PublicationReviewTask }>()
const emit = defineEmits<{ changed: [] }>()
const metrics = ['views', 'completionRate', 'favorites', 'clicks', 'productionMinutes'] as const
const labels = { views: '播放量', completionRate: '完播率（%）', favorites: '收藏数', clicks: '点击数', productionMinutes: '本期制作耗时（分钟）' }
const values = ref<Record<typeof metrics[number], string>>(Object.fromEntries(metrics.map(key => [key, String(props.task.measurement?.[key] ?? '')])) as Record<typeof metrics[number], string>)
const observedAt = ref(props.task.measurement?.observedAt ?? '')
const { pending, errorMessage, run } = useWorkbenchMutation()

async function submit() {
  const result = await run(() => $fetch(`/api/campaigns/${encodeURIComponent(props.campaign.id)}/measurements`, {
    method: 'POST',
    body: {
      expectedRevision: props.campaign.revision,
      platform: props.task.platform,
      window: props.task.window,
      publicationUrl: props.task.publicationUrl,
      observedAt: observedAt.value ? new Date(observedAt.value).toISOString() : new Date().toISOString(),
      ...Object.fromEntries(metrics.filter(key => values.value[key] !== '').map(key => [key, Number(values.value[key])])),
    },
  }))
  if (result)
    emit('changed')
}
</script>

<template>
  <article class="control-panel measurement-form">
    <h3>{{ PLATFORM_LABELS[task.platform] }} · {{ task.window === '24h' ? '24 小时' : '7 天' }}</h3>
    <p>{{ task.status === 'recorded' ? '已记录' : task.status === 'due' ? '待复盘' : '尚未到期' }} · {{ new Date(task.dueAt).toLocaleString('zh-CN') }}</p>
    <a :href="task.publicationUrl" target="_blank" rel="noreferrer">查看已发布内容</a>
    <details :open="task.status === 'due'">
      <summary>{{ task.measurement ? '查看／修正数据' : '记录实际数据' }}</summary>
      <form @submit.prevent="submit">
        <label>观测时间（留空为现在）<Input v-model="observedAt" placeholder="ISO 时间，例如 2026-09-19T12:00:00+08:00" :disabled="pending" /></label>
        <label v-for="metric in metrics" :key="metric">{{ labels[metric] }}<Input v-model="values[metric]" type="number" min="0" :max="metric === 'completionRate' ? 100 : undefined" :step="['completionRate', 'productionMinutes'].includes(metric) ? 'any' : '1'" :disabled="pending" /></label>
        <p>无法取得的指标留空。晚于计划时间采集时，会保留实际观测时间。</p>
        <Button :disabled="pending || task.status === 'upcoming' || metrics.every(metric => values[metric] === '')">
          保存复盘数据
        </Button>
      </form>
    </details>
    <p v-if="errorMessage" role="alert">
      {{ errorMessage }}
    </p>
  </article>
</template>

<style scoped>
.measurement-form, .measurement-form form, .measurement-form label { display: grid; gap: 10px; }
.measurement-form a { color: var(--interactive); }
.measurement-form form { margin-top: 16px; }
</style>
