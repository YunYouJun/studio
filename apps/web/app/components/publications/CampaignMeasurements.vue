<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import { createMeasurementReport, getPublicationReviewTasks } from '@yunyoujun/studio-core'
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { downloadBrowserBlob } from '../../utils/browser-download'
import { Button } from '../ui/button'
import PublicationMeasurementForm from './PublicationMeasurementForm.vue'

const props = defineProps<{ campaign: Campaign }>()
const emit = defineEmits<{ changed: [] }>()
const now = shallowRef(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = new Date()
  }, 60_000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
})
const tasks = computed(() => getPublicationReviewTasks(props.campaign, now.value))

function download() {
  downloadBrowserBlob(new Blob([createMeasurementReport(props.campaign)], { type: 'text/markdown;charset=utf-8' }), 'publication-review.md')
}
</script>

<template>
  <section class="measurement-workspace">
    <p>按实际发布时间列出 24 小时与 7 天的复盘任务。当前支持人工采集和页面到期提示。</p>
    <Button variant="outline" :disabled="!tasks.some(task => task.measurement)" @click="download">
      导出脱敏复盘候选
    </Button>
    <p v-if="!tasks.length">
      登记真实发布链接与时间后，将显示复盘任务。
    </p>
    <PublicationMeasurementForm v-for="task in tasks" :key="`${task.platform}:${task.window}:${task.measurement?.recordedAt ?? ''}`" :campaign="campaign" :task="task" @changed="emit('changed')" />
  </section>
</template>

<style scoped>
.measurement-workspace { display: grid; gap: 16px; }
</style>
