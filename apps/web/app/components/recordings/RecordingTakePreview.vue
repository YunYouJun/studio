<script setup lang="ts">
import type { RecordingPreview } from '../../../shared/recording-capture-types'
import { Download } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import { computed } from 'vue'
import RecordingDenoisePreview from './RecordingDenoisePreview.vue'

const props = defineProps<{ recording: RecordingPreview, number: number, denoiseEnabled?: boolean, busy?: boolean }>()
const emit = defineEmits<{ download: [], source: [], retry: [], remove: [], processingPending: [value: boolean] }>()
defineSlots<{ actions?: (props: { recording: RecordingPreview }) => unknown }>()
const cacheLabel = computed(() => ({ saving: '正在缓存，请稍候', saved: '已缓存，可在此浏览器刷新恢复', failed: '未缓存，请先下载原件' })[props.recording.cacheState])
const roleLabel = computed(() => props.recording.source.role === 'xiaoyun' ? '小云' : '作者')
const takeLabel = computed(() => props.recording.source.purpose === 'test' ? `试录 ${props.recording.source.takeNumber ?? props.number}` : props.recording.source.takeNumber ? `第 ${props.recording.source.takeNumber} 遍` : `录音 ${props.number}`)

function remove(): void {
  // Removal follows the user's confirmation that a durable original exists.
  // eslint-disable-next-line no-alert
  if (window.confirm('请先确认录音原件已保存到电脑。移除本机缓存后，此页将无法恢复这段录音。确定移除？'))
    emit('remove')
}
</script>

<template>
  <article class="recording-take">
    <div class="take-caption">
      <strong>{{ recording.source.segmentTitle || '整稿录音' }} · {{ takeLabel }} · {{ roleLabel }}</strong><span>{{ (recording.durationMs / 1000).toFixed(1) }} 秒</span><span>{{ recording.source.label }}</span>
    </div>
    <p v-if="denoiseEnabled" class="take-help">
      原声 · 未经录后降噪
    </p>
    <audio :src="recording.url" controls preload="metadata" :aria-label="`试听录音 ${number}`" />
    <p v-if="recording.source.purpose === 'test'" class="take-help">
      设备试录 · 试听确认后，请点击「开始正式录音」另录一遍。
    </p>
    <p v-if="recording.recovered" class="take-recovered" role="status">
      中断恢复片段，可能不完整。请先试听，确认内容和结尾是否需要补录。
    </p>
    <p class="take-cache" :data-failed="recording.cacheState === 'failed'" role="status">
      {{ cacheLabel }}<YlfButton v-if="recording.cacheState === 'failed'" variant="ghost" size="sm" @click="emit('retry')">
        重试缓存
      </YlfButton>
    </p>
    <div class="take-downloads">
      <YlfButton tag="a" :href="recording.url" :download="recording.filename" variant="soft" size="sm" @click="emit('download')">
        <template #icon>
          <Download :size="14" aria-hidden="true" />
        </template>下载录音
      </YlfButton>
      <YlfButton variant="ghost" size="sm" @click="emit('source')">
        下载来源记录
      </YlfButton>
      <span class="take-format">{{ recording.mimeType.split(';')[0] }}</span>
      <YlfButton v-if="recording.audioDownloadRequested" variant="ghost" size="sm" :disabled="recording.cacheState === 'saving'" @click="remove">
        移除本机缓存
      </YlfButton>
    </div>
    <p v-if="recording.audioDownloadRequested" class="take-help">
      已请求下载，请确认文件已保存到电脑。
    </p>
    <p v-else class="take-help">
      请下载原件到电脑；浏览器缓存仅供本机恢复，清理网站数据会移除它。
    </p>
    <RecordingDenoisePreview v-if="denoiseEnabled" :recording="recording" :disabled="busy" @pending-change="emit('processingPending', $event)" />
    <div v-if="$slots.actions" class="take-actions">
      <slot name="actions" :recording="recording" />
    </div>
  </article>
</template>

<style scoped>
.recording-take { border-top: 1px solid var(--ylf-c-border); padding-top: 16px; }
.take-caption, .take-downloads, .take-cache { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.take-caption { font-size: 13px; margin-bottom: 10px; }
.take-caption > span, .take-format, .take-help, .take-cache { font-size: 12px; color: var(--ylf-c-text-3); }
.recording-take audio { display: block; width: 100%; height: 36px; margin-bottom: 10px; }
.take-cache { margin: 8px 0 12px; line-height: 1.7; }
.take-cache[data-failed='true'] { color: var(--ylf-status-danger-text); }
.take-help { margin: 10px 0 0; line-height: 1.7; }
.take-recovered { font-size: 12px; line-height: 1.7; color: var(--ylf-status-warning-text); }
.take-actions { margin-top: 12px; }
</style>
