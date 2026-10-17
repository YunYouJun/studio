<script setup lang="ts">
import type { RecordingCaptureSource, RecordingPreview } from '../../../shared/recording-capture-types'
import type { RecordingDeviceReadiness } from '../../../shared/recording-preparation-types'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfCheckbox from '@yunlefun/vue/components/YlfCheckbox.vue'
import { computed, shallowRef, useId, watch } from 'vue'
import { useRecordingPreparation } from '../../composables/useRecordingPreparation'

const props = defineProps<{ source: RecordingCaptureSource, device: RecordingDeviceReadiness, recordings: RecordingPreview[], busy: boolean }>()
const { scriptChecked, latestTake, listened, ready, nextStep, confirmListening } = useRecordingPreparation(() => props.source, () => props.device, () => props.recordings)
const expanded = shallowRef(true)
const checkboxId = useId()
const roleLabel = computed(() => props.source.role === 'xiaoyun' ? '小云' : '作者')
const takeLabel = computed(() => latestTake.value ? `${latestTake.value.source.purpose === 'test' ? '试录 · ' : ''}${latestTake.value.source.segmentTitle || '整稿录音'}${latestTake.value.source.takeNumber ? ` · 第 ${latestTake.value.source.takeNumber} 遍` : ''} · ${(latestTake.value.durationMs / 1000).toFixed(1)} 秒` : '')

watch(() => props.busy, (busy) => {
  if (busy)
    expanded.value = false
})
watch(latestTake, (take, previous) => {
  if (take && take.id !== previous?.id && !props.busy && !listened.value)
    expanded.value = true
})

function toggle(event: Event): void {
  expanded.value = (event.target as HTMLDetailsElement).open
}
</script>

<template>
  <details class="recording-preparation" :open="expanded" @toggle="toggle">
    <summary class="preparation-summary">
      <strong>{{ ready ? '录制准备完成' : '录制准备' }}</strong><span>{{ nextStep }}</span>
    </summary>
    <div class="preparation-checks">
      <label class="preparation-script" :for="checkboxId">
        <YlfCheckbox :id="checkboxId" v-model="scriptChecked" :disabled="busy" />
        <span>我已核对当前显示稿件与要读的内容<small>{{ source.label }} · {{ roleLabel }}</small></span>
      </label>
      <p class="preparation-device">
        麦克风：{{ device.connected ? device.deviceLabel : '请在下方选择设备并连接' }}
      </p>
      <div class="preparation-listening">
        <template v-if="listened">
          <span class="preparation-confirmed">已由你确认当前稿件和麦克风的录音清楚。</span>
        </template>
        <template v-else-if="latestTake">
          <span>请试听下方片段「{{ takeLabel }}」，确认音量、噪声和完整性。</span>
          <YlfButton size="sm" variant="soft" :disabled="busy" @click="confirmListening">
            我已试听，声音清楚
          </YlfButton>
        </template>
        <span v-else>连接麦克风后，点击「试录 20 秒」，自动结束后在下方试听；也可以提前结束试录。</span>
      </div>
      <p class="preparation-note">
        本次试录检查可按需跳过，核稿勾选不代表制作稿采用或审批。切换稿件、角色或麦克风后，请重新确认。
      </p>
    </div>
  </details>
</template>

<style scoped>
.recording-preparation { margin-top: 18px; border-radius: var(--ylf-radius-sm); padding: 10px 12px; background: var(--ylf-c-bg-soft); font-size: 12px; line-height: 1.7; }
.preparation-summary { cursor: pointer; color: var(--ylf-c-text-2); }
.preparation-summary strong { font-weight: 500; color: var(--ylf-c-text); margin-right: 12px; }
.preparation-checks { display: grid; gap: 10px; padding-top: 12px; }
.preparation-script { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; color: var(--ylf-c-text); }
.preparation-script :deep(.ylf-checkbox) { margin-top: 2px; flex-shrink: 0; }
.preparation-script small { display: block; color: var(--ylf-c-text-3); font-size: 11px; }
.preparation-device, .preparation-note { margin: 0; color: var(--ylf-c-text-3); }
.preparation-listening { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; color: var(--ylf-c-text-2); }
.preparation-confirmed { color: var(--ylf-status-success-text); }
.preparation-note { font-size: 11px; }
</style>
