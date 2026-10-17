import type { RememberedMicrophone } from '../../shared/microphone-selection'
import type { RecordingCaptureSnapshot } from '../../shared/recording-capture-types'
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { MICROPHONE_SELECTION_STORAGE_KEY, SYSTEM_DEFAULT_MICROPHONE_ID } from '../../shared/microphone-selection'

function isConcreteDevice(deviceId: string): boolean {
  return !!deviceId && !['default', 'communications', SYSTEM_DEFAULT_MICROPHONE_ID].includes(deviceId)
}

export function useMicrophoneSelection(snapshot: () => RecordingCaptureSnapshot, connect: (deviceId?: string) => Promise<void> | void, disconnect: () => void) {
  const selected = shallowRef({ deviceId: SYSTEM_DEFAULT_MICROPHONE_ID, label: '系统默认' })
  const requested = shallowRef(false)
  let disposed = false
  const selectedId = computed(() => selected.value.deviceId)
  const live = computed(() => ['ready', 'recording', 'paused', 'stopping'].includes(snapshot().state) && !!snapshot().deviceId && !!snapshot().deviceLabel)
  const devices = computed(() => {
    const current = snapshot()
    const listed = current.devices.filter(device => isConcreteDevice(device.value))
    if (!live.value || !isConcreteDevice(current.deviceId))
      return listed
    const actual = { value: current.deviceId, label: current.deviceLabel }
    return listed.some(device => device.value === actual.value) ? listed.map(device => device.value === actual.value ? actual : device) : [...listed, actual]
  })
  const selectedDevice = computed(() => devices.value.find(device => device.value === selectedId.value))
  const usingDefault = computed(() => selectedId.value === SYSTEM_DEFAULT_MICROPHONE_ID)
  const connecting = computed(() => requested.value || snapshot().state === 'connecting')
  const locked = computed(() => connecting.value || ['recording', 'paused', 'stopping'].includes(snapshot().state))
  const options = computed(() => [
    { value: SYSTEM_DEFAULT_MICROPHONE_ID, label: '系统默认（可能是 iPhone）' },
    ...devices.value,
    ...(!usingDefault.value && !selectedDevice.value ? [{ value: selectedId.value, label: `${selected.value.label}（当前未发现）` }] : []),
  ])
  const canConnect = computed(() => !disposed && !locked.value && snapshot().state === 'idle' && (usingDefault.value || !!selectedDevice.value))
  const connectLabel = computed(() => connecting.value ? '正在连接麦克风…' : usingDefault.value ? '连接系统默认麦克风' : '连接所选麦克风')
  const selectionHint = computed(() => {
    if (!usingDefault.value && !selectedDevice.value)
      return `${selected.value.label} 当前未发现。请接入后刷新，或手动选择其他设备。`
    if (usingDefault.value)
      return '将使用浏览器或系统当前默认输入，可能连接到 iPhone。'
    return '选择只设置下一次使用的设备，点击连接后才会启用麦克风。'
  })

  function rememberConnectedDevice(): void {
    const current = snapshot()
    requested.value = false
    if (!current.deviceId || !current.deviceLabel)
      return
    if (!isConcreteDevice(current.deviceId)) {
      selected.value = { deviceId: SYSTEM_DEFAULT_MICROPHONE_ID, label: '系统默认' }
      try {
        window.localStorage.removeItem(MICROPHONE_SELECTION_STORAGE_KEY)
      }
      catch { /* Do not retain an alias as a specific microphone preference. */ }
      return
    }
    selected.value = { deviceId: current.deviceId, label: current.deviceLabel }
    try {
      const saved: RememberedMicrophone = { version: 1, ...selected.value }
      window.localStorage.setItem(MICROPHONE_SELECTION_STORAGE_KEY, JSON.stringify(saved))
    }
    catch { /* Microphone selection still works when browser storage is unavailable. */ }
  }

  function select(deviceId: string | undefined): void {
    if (!deviceId || locked.value || disposed)
      return
    if (!isConcreteDevice(deviceId))
      deviceId = SYSTEM_DEFAULT_MICROPHONE_ID
    const label = deviceId === SYSTEM_DEFAULT_MICROPHONE_ID ? '系统默认' : devices.value.find(device => device.value === deviceId)?.label ?? selected.value.label
    selected.value = { deviceId, label }
    if (snapshot().state === 'ready' && deviceId !== snapshot().deviceId)
      disconnect()
  }

  async function connectSelected(): Promise<void> {
    if (disposed || !canConnect.value)
      return
    requested.value = true
    try {
      const result = connect(usingDefault.value ? undefined : selectedId.value)
      if (result) {
        await result
        if (!disposed && requested.value && snapshot().state !== 'connecting') {
          if (snapshot().state === 'ready')
            rememberConnectedDevice()
          else
            requested.value = false
        }
      }
    }
    catch (error) {
      requested.value = false
      throw error
    }
  }

  watch(() => [snapshot().state, snapshot().deviceId, snapshot().deviceLabel] as const, ([state], [previousState]) => {
    if (!requested.value || disposed)
      return
    if (state === 'ready')
      rememberConnectedDevice()
    else if (state === 'idle' && previousState === 'connecting')
      requested.value = false
  }, { flush: 'sync' })
  onMounted(() => {
    if (live.value) {
      const current = snapshot()
      selected.value = isConcreteDevice(current.deviceId) ? { deviceId: current.deviceId, label: current.deviceLabel } : { deviceId: SYSTEM_DEFAULT_MICROPHONE_ID, label: '系统默认' }
      return
    }
    try {
      const saved = JSON.parse(window.localStorage.getItem(MICROPHONE_SELECTION_STORAGE_KEY) ?? 'null') as Partial<RememberedMicrophone> | null
      if (saved?.version === 1 && typeof saved.deviceId === 'string' && isConcreteDevice(saved.deviceId) && typeof saved.label === 'string' && saved.label)
        selected.value = { deviceId: saved.deviceId, label: saved.label }
    }
    catch { /* A missing or invalid preference leaves the explicit system-default option selected. */ }
  })
  onBeforeUnmount(() => {
    disposed = true
    requested.value = false
  })

  return { selectedId, options, select, connectSelected, canConnect, selectionHint, connectLabel, connecting }
}
