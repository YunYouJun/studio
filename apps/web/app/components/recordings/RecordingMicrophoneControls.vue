<script setup lang="ts">
import type { RecordingCaptureSnapshot } from '../../../shared/recording-capture-types'
import { Mic, RefreshCw, Unplug } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfSelect from '@yunlefun/vue/components/YlfSelect.vue'
import { computed } from 'vue'
import { useMicrophoneSelection } from '../../composables/useMicrophoneSelection'
import RecordingMicrophoneHelp from './RecordingMicrophoneHelp.vue'

const props = defineProps<{ snapshot: RecordingCaptureSnapshot, supported: boolean, locked: boolean, level?: number }>()
const emit = defineEmits<{ connect: [deviceId?: string], disconnect: [], refresh: [] }>()
const { selectedId, options, select, connectSelected, canConnect, selectionHint, connectLabel, connecting } = useMicrophoneSelection(() => props.snapshot, deviceId => emit('connect', deviceId), () => emit('disconnect'))
const connected = computed(() => !!props.snapshot.deviceLabel && !['idle', 'connecting'].includes(props.snapshot.state))
</script>

<template>
  <div v-if="supported" class="microphone-controls">
    <div class="microphone-row">
      <label class="microphone-label">麦克风
        <YlfSelect :model-value="selectedId" :options="options" :disabled="locked || connecting" size="sm" aria-label="录音麦克风" @update:model-value="select" />
      </label>
      <YlfButton v-if="connecting" variant="secondary" size="sm" @click="emit('disconnect')">
        取消连接
      </YlfButton>
      <YlfButton v-else-if="connected" variant="ghost" size="sm" :disabled="locked" @click="emit('disconnect')">
        <template #icon>
          <Unplug :size="14" aria-hidden="true" />
        </template>断开麦克风
      </YlfButton>
      <YlfButton v-else variant="soft" size="sm" :disabled="locked || !canConnect" @click="connectSelected">
        <template #icon>
          <Mic :size="15" aria-hidden="true" />
        </template>{{ connectLabel }}
      </YlfButton>
      <div v-if="level !== undefined" class="microphone-meter" role="meter" aria-label="麦克风音量" :aria-valuenow="Math.round(level * 100)" :aria-valuemin="0" :aria-valuemax="100">
        <span class="microphone-meter-fill" :style="{ width: `${level * 100}%` }" />
      </div>
    </div>
    <p v-if="!connected && !connecting" class="microphone-hint" role="status">
      {{ selectionHint }}
    </p>
    <p v-else-if="snapshot.state === 'ready'" class="microphone-hint">
      麦克风保持连接，方便继续录制；仅试听时可断开。
    </p>
    <p v-if="snapshot.devicesError" class="microphone-error" role="status">
      {{ snapshot.devicesError }}
    </p>
    <details class="microphone-settings">
      <summary>设备设置与帮助</summary>
      <YlfButton variant="ghost" size="sm" :disabled="snapshot.devicesState === 'refreshing'" @click="emit('refresh')">
        <template #icon>
          <RefreshCw :size="14" aria-hidden="true" />
        </template>{{ snapshot.devicesState === 'refreshing' ? '正在刷新设备…' : '刷新设备列表' }}
      </YlfButton>
      <RecordingMicrophoneHelp />
    </details>
  </div>
  <p v-else class="microphone-hint">
    此浏览器暂不支持直接录音。请在 Chrome 或 Safari 的 localhost／HTTPS 页面打开，或使用 QuickTime 录制。
  </p>
</template>

<style scoped>
.microphone-controls { margin: 14px 0; }
.microphone-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.microphone-label { display: flex; align-items: center; gap: 10px; min-width: 0; font-size: 12px; color: var(--ylf-c-text-2); }
.microphone-label :deep(.ylf-select__trigger) { max-width: min(380px, 65vw); }
.microphone-label :deep(.ylf-select__label) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.microphone-hint, .microphone-settings { font-size: 12px; line-height: 1.7; color: var(--ylf-c-text-3); margin: 8px 0 0; }
.microphone-settings summary { cursor: pointer; }
.microphone-settings[open] > :not(summary) { margin-top: 8px; }
.microphone-error { margin: 8px 0; font-size: 12px; color: var(--ylf-status-danger-text); }
.microphone-meter { height: 6px; width: 112px; border-radius: var(--ylf-radius-pill); overflow: hidden; background: var(--ylf-c-bg-mute); }
.microphone-meter-fill { display: block; height: 100%; background: var(--ylf-status-success); transition: width 100ms linear; }
</style>
