import type { RecordingCaptureSnapshot } from '../../shared/recording-capture-types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, defineComponent, shallowRef } from 'vue'
import { MICROPHONE_SELECTION_STORAGE_KEY, SYSTEM_DEFAULT_MICROPHONE_ID } from '../../shared/microphone-selection'
import { useMicrophoneSelection } from './useMicrophoneSelection'

const renderer = createRenderer<object, object>({
  patchProp: () => {},
  insert: () => {},
  remove: () => {},
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  setText: () => {},
  setElementText: () => {},
  parentNode: () => null,
  nextSibling: () => null,
})
const cleanups: (() => void)[] = []
const devices = [{ value: 'mac-mic', label: 'Mac 麦克风' }, { value: 'phone-mic', label: 'iPhone 麦克风' }]
let values: Map<string, string>

function mount(initial: Partial<RecordingCaptureSnapshot> = {}) {
  const snapshot = shallowRef<RecordingCaptureSnapshot>({ state: 'idle', deviceId: '', deviceLabel: '', devices, ...initial })
  const connect = vi.fn<(deviceId?: string) => Promise<void> | void>(() => {
    snapshot.value = { ...snapshot.value, state: 'connecting' }
  })
  const disconnect = vi.fn(() => {
    snapshot.value = { ...snapshot.value, state: 'idle', deviceId: '', deviceLabel: '' }
  })
  let selection!: ReturnType<typeof useMicrophoneSelection>
  const app = renderer.createApp(defineComponent({
    setup() {
      selection = useMicrophoneSelection(() => snapshot.value, connect, disconnect)
      return () => null
    },
  }))
  app.mount({})
  cleanups.push(() => app.unmount())
  function connected(deviceId: string, deviceLabel = devices.find(device => device.value === deviceId)?.label ?? '系统麦克风'): void {
    snapshot.value = { ...snapshot.value, state: 'ready', deviceId, deviceLabel }
  }
  return { selection, snapshot, connect, disconnect, connected }
}

beforeEach(() => {
  values = new Map()
  vi.stubGlobal('window', { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } })
})
afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup())
  vi.unstubAllGlobals()
})

describe('explicit microphone selection', () => {
  it('starts with an explicit system-default option without connecting', () => {
    const { selection, connect } = mount()
    expect(selection.selectedId.value).toBe(SYSTEM_DEFAULT_MICROPHONE_ID)
    expect(selection.connectLabel.value).toBe('连接系统默认麦克风')
    expect(selection.selectionHint.value).toContain('可能连接到 iPhone')
    expect(selection.canConnect.value).toBe(true)
    expect(connect).not.toHaveBeenCalled()
  })

  it('restores the saved selection without acquiring the microphone', () => {
    values.set(MICROPHONE_SELECTION_STORAGE_KEY, JSON.stringify({ version: 1, deviceId: 'mac-mic', label: 'Mac 麦克风' }))
    const { selection, connect } = mount()
    expect(selection.selectedId.value).toBe('mac-mic')
    expect(selection.canConnect.value).toBe(true)
    expect(connect).not.toHaveBeenCalled()
  })

  it('only passes the selected concrete device on an explicit connect action', async () => {
    const { selection, connect, connected } = mount()
    selection.select('mac-mic')
    expect(connect).not.toHaveBeenCalled()
    expect(values.has(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(false)
    await selection.connectSelected()
    expect(connect).toHaveBeenCalledExactlyOnceWith('mac-mic')
    expect(values.has(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(false)
    connected('mac-mic')
    expect(JSON.parse(values.get(MICROPHONE_SELECTION_STORAGE_KEY)!)).toEqual({ version: 1, deviceId: 'mac-mic', label: 'Mac 麦克风' })
  })

  it('remembers the actual input after a system-default connection, then restores it without reconnecting', async () => {
    const first = mount()
    await first.selection.connectSelected()
    expect(first.connect).toHaveBeenCalledExactlyOnceWith(undefined)
    first.connected('phone-mic')
    expect(first.selection.selectedId.value).toBe('phone-mic')
    first.disconnect()
    expect(first.selection.selectedId.value).toBe('phone-mic')
    const next = mount()
    expect(next.selection.selectedId.value).toBe('phone-mic')
    expect(next.connect).not.toHaveBeenCalled()
    await next.selection.connectSelected()
    expect(next.connect).toHaveBeenCalledExactlyOnceWith('phone-mic')
  })

  it('preserves a missing selection through device refreshes without falling back or connecting', async () => {
    values.set(MICROPHONE_SELECTION_STORAGE_KEY, JSON.stringify({ version: 1, deviceId: 'missing-mic', label: 'USB 麦克风' }))
    const { selection, snapshot, connect } = mount()
    expect(selection.selectedId.value).toBe('missing-mic')
    expect(selection.canConnect.value).toBe(false)
    expect(selection.selectionHint.value).toContain('当前未发现')
    expect(selection.options.value).toContainEqual({ value: 'missing-mic', label: 'USB 麦克风（当前未发现）' })
    await selection.connectSelected()
    expect(connect).not.toHaveBeenCalled()
    snapshot.value = { ...snapshot.value, devices: [...devices, { value: 'missing-mic', label: 'USB 麦克风' }] }
    expect(selection.selectedId.value).toBe('missing-mic')
    expect(selection.canConnect.value).toBe(true)
    snapshot.value = { ...snapshot.value, devices: [] }
    expect(selection.selectedId.value).toBe('missing-mic')
    expect(selection.canConnect.value).toBe(false)
    expect(connect).not.toHaveBeenCalled()
  })

  it('disconnects a different active input on selection, then waits for the explicit connect action', async () => {
    const { selection, connect, disconnect, connected, snapshot } = mount()
    selection.select('mac-mic')
    await selection.connectSelected()
    connected('mac-mic')
    selection.select('mac-mic')
    expect(disconnect).not.toHaveBeenCalled()
    selection.select('phone-mic')
    expect(disconnect).toHaveBeenCalledOnce()
    expect(snapshot.value.state).toBe('idle')
    expect(connect).toHaveBeenCalledOnce()
    expect(selection.selectedId.value).toBe('phone-mic')
    await selection.connectSelected()
    expect(connect).toHaveBeenLastCalledWith('phone-mic')
    connected('phone-mic')
    expect(JSON.parse(values.get(MICROPHONE_SELECTION_STORAGE_KEY)!).deviceId).toBe('phone-mic')
  })

  it('guards pending requests and releases the guard after a connection failure', async () => {
    const { selection, snapshot, connect } = mount()
    selection.select('mac-mic')
    await selection.connectSelected()
    await selection.connectSelected()
    selection.select('phone-mic')
    expect(connect).toHaveBeenCalledOnce()
    expect(selection.selectedId.value).toBe('mac-mic')
    expect(selection.canConnect.value).toBe(false)
    snapshot.value = { ...snapshot.value, state: 'idle' }
    expect(selection.canConnect.value).toBe(true)
    expect(values.has(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(false)
  })

  it('also supports a promise-based connection callback', async () => {
    const { selection, connect, connected } = mount()
    connect.mockImplementation(async () => {
      connected('mac-mic')
    })
    selection.select('mac-mic')
    await selection.connectSelected()
    expect(selection.connecting.value).toBe(false)
    expect(JSON.parse(values.get(MICROPHONE_SELECTION_STORAGE_KEY)!).deviceId).toBe('mac-mic')
  })

  it.each(['default', 'communications'])('never restores or remembers the browser alias %s as a concrete device', async (alias) => {
    values.set(MICROPHONE_SELECTION_STORAGE_KEY, JSON.stringify({ version: 1, deviceId: alias, label: '默认 iPhone' }))
    const { selection, snapshot, connected } = mount()
    snapshot.value = { ...snapshot.value, devices: [...devices, { value: alias, label: '默认 iPhone' }] }
    expect(selection.selectedId.value).toBe(SYSTEM_DEFAULT_MICROPHONE_ID)
    expect(selection.options.value.some(option => option.value === alias)).toBe(false)
    await selection.connectSelected()
    connected(alias, '默认 iPhone')
    expect(selection.selectedId.value).toBe(SYSTEM_DEFAULT_MICROPHONE_ID)
    expect(values.has(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(false)
    expect(selection.selectionHint.value).toContain('可能连接到 iPhone')
  })

  it.each(['ready', 'recording', 'paused', 'stopping'] as const)('shows the existing live input on mount while %s without reconnecting or overwriting preferences', (state) => {
    const stored = JSON.stringify({ version: 1, deviceId: 'mac-mic', label: 'Mac 麦克风' })
    values.set(MICROPHONE_SELECTION_STORAGE_KEY, stored)
    const { selection, connect, disconnect } = mount({ state, deviceId: 'phone-mic', deviceLabel: '当前 iPhone', devices: [] })
    expect(selection.selectedId.value).toBe('phone-mic')
    expect(selection.options.value).toContainEqual({ value: 'phone-mic', label: '当前 iPhone' })
    expect(selection.selectionHint.value).not.toContain('当前未发现')
    expect(connect).not.toHaveBeenCalled()
    expect(disconnect).not.toHaveBeenCalled()
    expect(values.get(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(stored)
  })

  it.each(['default', 'communications'])('shows an existing live alias %s as system default without writing preferences', (deviceId) => {
    const stored = JSON.stringify({ version: 1, deviceId: 'mac-mic', label: 'Mac 麦克风' })
    values.set(MICROPHONE_SELECTION_STORAGE_KEY, stored)
    const { selection, connect } = mount({ state: 'ready', deviceId, deviceLabel: '默认 iPhone' })
    expect(selection.selectedId.value).toBe(SYSTEM_DEFAULT_MICROPHONE_ID)
    expect(selection.selectionHint.value).toContain('可能连接到 iPhone')
    expect(connect).not.toHaveBeenCalled()
    expect(values.get(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(stored)
  })

  it('shows the actual live device label when an older device list has a stale label', () => {
    const { selection, connect } = mount({ state: 'ready', deviceId: 'phone-mic', deviceLabel: '当前 iPhone 名称' })
    expect(selection.options.value).toContainEqual({ value: 'phone-mic', label: '当前 iPhone 名称' })
    expect(connect).not.toHaveBeenCalled()
    expect(values.has(MICROPHONE_SELECTION_STORAGE_KEY)).toBe(false)
  })
})
