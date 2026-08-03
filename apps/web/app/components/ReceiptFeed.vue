<script setup lang="ts">
import type { StudioReceipt } from '@yunyoujun/studio-core'
import { CheckCircle2, CircleAlert, GitCommitHorizontal } from '@lucide/vue'
import { computed } from '#imports'
import { Badge } from './ui/badge'

interface Props {
  receipts: StudioReceipt[]
}

const props = defineProps<Props>()

const feedbackCount = computed(() => props.receipts.filter(receipt => receipt.kind === 'platform_feedback').length)

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    month: 'numeric',
    day: 'numeric',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(value))
}
</script>

<template>
  <aside class="receipt-feed">
    <header>
      <div>
        <span class="utility-label">Receipt stream</span>
        <h2>执行回执</h2>
      </div>
      <Badge variant="warning">
        {{ feedbackCount }} 改进项
      </Badge>
    </header>

    <ol v-if="props.receipts.length" class="receipt-list">
      <li v-for="receipt in props.receipts.slice(0, 12)" :key="receipt.id">
        <span class="receipt-icon" :class="receipt.status">
          <CircleAlert v-if="receipt.status !== 'succeeded'" :size="15" />
          <CheckCircle2 v-else :size="15" />
        </span>
        <div>
          <span>{{ formatTime(receipt.createdAt) }}</span>
          <strong>{{ receipt.summary }}</strong>
          <a v-if="receipt.outputs[0]?.url" :href="receipt.outputs[0].url" rel="noreferrer" target="_blank">
            打开结果
          </a>
        </div>
      </li>
    </ol>
    <div v-else class="receipt-empty">
      <GitCommitHorizontal :size="22" />
      <p>创建项目或登记发布后，结构化回执会出现在这里。</p>
    </div>
  </aside>
</template>
