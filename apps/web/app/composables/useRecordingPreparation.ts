import type { RecordingCaptureSource, RecordingPreview } from '../../shared/recording-capture-types'
import type { RecordingDeviceReadiness, RecordingListeningConfirmation } from '../../shared/recording-preparation-types'
import { computed, shallowRef, watch } from 'vue'

function sourceIdentity(source: RecordingCaptureSource): string {
  return JSON.stringify([source.revision, source.contentHash, source.artifactRef ?? '', source.sourceUrl ?? '', source.campaignId ?? '', source.role ?? ''])
}

export function useRecordingPreparation(source: () => RecordingCaptureSource, device: () => RecordingDeviceReadiness, recordings: () => readonly RecordingPreview[]) {
  const scriptChecked = shallowRef(false)
  const confirmation = shallowRef<RecordingListeningConfirmation>()
  const scriptIdentity = computed(() => sourceIdentity(source()))
  const deviceIdentity = computed(() => JSON.stringify([device().connected, device().deviceId, device().deviceLabel]))
  const context = computed(() => `${scriptIdentity.value}:${deviceIdentity.value}`)
  const latestTake = computed(() => {
    const currentDevice = device()
    if (!currentDevice.connected || !currentDevice.deviceId)
      return undefined
    return recordings()
      .filter(take => !take.recovered
        && take.durationMs > 0
        && take.blob.size > 0
        && sourceIdentity(take.source) === scriptIdentity.value
        && take.deviceId === currentDevice.deviceId
        && take.deviceLabel === currentDevice.deviceLabel)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0]
  })
  const listened = computed(() => !!confirmation.value && confirmation.value.context === context.value)
  const ready = computed(() => scriptChecked.value && device().connected && listened.value)
  const nextStep = computed(() => {
    if (!scriptChecked.value)
      return '核对当前显示的稿件'
    if (!device().connected)
      return '选择并连接麦克风'
    if (!latestTake.value && !listened.value)
      return '试录约 20 秒，结束后试听'
    if (!listened.value)
      return '试听最近片段，再确认声音清楚'
    return '逐段录制，读完留 3 秒安静再结束'
  })

  function confirmListening(): void {
    if (latestTake.value)
      confirmation.value = { context: context.value, takeId: latestTake.value.id }
  }

  watch(scriptIdentity, () => {
    scriptChecked.value = false
    confirmation.value = undefined
  }, { flush: 'sync' })
  watch(deviceIdentity, () => {
    confirmation.value = undefined
  }, { flush: 'sync' })

  return { scriptChecked, latestTake, listened, ready, nextStep, confirmListening }
}
