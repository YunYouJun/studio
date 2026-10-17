import type { RecordingTransportCapture } from '../../shared/recording-transport-types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, defineComponent, reactive, shallowRef } from 'vue'
import { useRecordingTransport } from './useRecordingTransport'
import { useTeleprompter } from './useTeleprompter'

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
let nextFrame: FrameRequestCallback | undefined

function mount() {
  const capture = reactive<RecordingTransportCapture>({
    snapshot: { state: 'ready', devices: [], deviceId: '', deviceLabel: 'Test mic' },
    starting: false,
    start: vi.fn(async (purpose?: 'test') => { capture.snapshot = { ...capture.snapshot, state: 'recording', purpose } }),
    pause: vi.fn(() => { capture.snapshot.state = 'paused' }),
    resume: vi.fn(() => { capture.snapshot.state = 'recording' }),
    stop: vi.fn(() => { capture.snapshot = { ...capture.snapshot, state: 'ready', purpose: undefined } }),
  })
  let prompter!: ReturnType<typeof useTeleprompter>
  let transport!: ReturnType<typeof useRecordingTransport>
  const reader = shallowRef({
    scrollTop: 0,
    clientHeight: 500,
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 50 }) }),
    getBoundingClientRect: () => ({ top: 0 }),
  } as unknown as HTMLElement)
  const app = renderer.createApp(defineComponent({
    setup() {
      prompter = useTeleprompter(reader, shallowRef('segment-1'))
      transport = useRecordingTransport(() => capture, prompter)
      return () => null
    },
  }))
  app.mount({})
  cleanups.push(() => app.unmount())
  return { capture, prompter, transport, reader }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    nextFrame = callback
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    nextFrame = undefined
  })
})

afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('linked teleprompter recording', () => {
  it('labels the normal action as formal recording and starts without the test purpose', async () => {
    const { capture, transport } = mount()
    expect(transport.playLabel.value).toBe('开始正式录音')
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    expect(capture.start).toHaveBeenCalledExactlyOnceWith()
  })

  it('starts a linked test from the current segment beginning after the countdown', async () => {
    const { capture, prompter, transport, reader } = mount()
    reader.value.scrollTop = 100
    prompter.state.value = 'paused'
    await transport.startTest()
    expect(reader.value.scrollTop).toBe(0)
    expect(prompter.state.value).toBe('countdown')
    expect(capture.start).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3000)
    expect(capture.start).toHaveBeenCalledExactlyOnceWith('test')
    expect(prompter.state.value).toBe('running')
    transport.toggle()
    expect(capture.snapshot.state).toBe('paused')
    transport.toggle()
    expect(capture.snapshot.state).toBe('recording')
    expect(capture.start).toHaveBeenCalledOnce()
  })

  it('cancels a test countdown through the existing transport action', async () => {
    const { capture, prompter, transport } = mount()
    await transport.startTest()
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    expect(capture.start).not.toHaveBeenCalled()
    expect(prompter.state.value).toBe('ready')
  })

  it('ignores repeated test starts during preparation and asynchronous startup', async () => {
    const { capture, prompter, transport } = mount()
    let completeStart!: () => void
    capture.start = vi.fn(() => new Promise<void>((resolve) => {
      completeStart = () => {
        capture.snapshot.state = 'recording'
        resolve()
      }
    }))
    await transport.startTest()
    await transport.startTest()
    await vi.advanceTimersByTimeAsync(3000)
    expect(prompter.state.value).toBe('starting')
    await transport.startTest()
    transport.toggle()
    expect(capture.start).toHaveBeenCalledExactlyOnceWith('test')
    completeStart()
    await vi.advanceTimersByTimeAsync(0)
    expect(prompter.state.value).toBe('running')
  })

  it.each(['idle', 'connecting', 'recording', 'paused', 'stopping'] as const)('does not start a test while capture is %s', async (state) => {
    const { capture, prompter, transport } = mount()
    capture.snapshot.state = state
    await transport.startTest()
    await vi.advanceTimersByTimeAsync(3000)
    expect(capture.start).not.toHaveBeenCalled()
    expect(prompter.state.value).toBe('ready')
  })

  it('starts an independent test immediately and resets the prompter', async () => {
    const { capture, prompter, transport, reader } = mount()
    transport.linked.value = false
    await vi.advanceTimersByTimeAsync(0)
    reader.value.scrollTop = 100
    prompter.run()
    await transport.startTest()
    expect(reader.value.scrollTop).toBe(0)
    expect(prompter.state.value).toBe('ready')
    expect(nextFrame).toBeUndefined()
    expect(capture.start).toHaveBeenCalledExactlyOnceWith('test')
  })

  it('guards independent test startup against duplicate clicks', async () => {
    const { capture, transport } = mount()
    transport.linked.value = false
    await vi.advanceTimersByTimeAsync(0)
    let completeStart!: () => void
    capture.start = vi.fn(() => new Promise<void>((resolve) => {
      completeStart = () => {
        capture.snapshot.state = 'recording'
        resolve()
      }
    }))
    const first = transport.startTest()
    expect(transport.locked.value).toBe(true)
    await transport.startTest()
    expect(capture.start).toHaveBeenCalledExactlyOnceWith('test')
    completeStart()
    await first
  })

  it('resets linked prompting when a timed test ends so formal recording starts at the beginning', async () => {
    const { capture, prompter, transport, reader } = mount()
    await transport.startTest()
    await vi.advanceTimersByTimeAsync(3000)
    reader.value.scrollTop = 100
    capture.snapshot.state = 'stopping'
    expect(prompter.state.value).toBe('ready')
    expect(nextFrame).toBeUndefined()
    capture.snapshot = { ...capture.snapshot, state: 'ready', purpose: undefined }
    expect(reader.value.scrollTop).toBe(0)
    expect(prompter.progress.value).toBe(0)
    expect(transport.playLabel.value).toBe('开始正式录音')
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    expect(capture.start).toHaveBeenLastCalledWith()
    expect(reader.value.scrollTop).toBe(0)
  })

  it('resets the segment when a test is manually ended', async () => {
    const { prompter, transport, reader } = mount()
    await transport.startTest()
    await vi.advanceTimersByTimeAsync(3000)
    reader.value.scrollTop = 100
    transport.finish()
    expect(reader.value.scrollTop).toBe(0)
    expect(prompter.state.value).toBe('ready')
  })

  it('waits for the countdown and a successful async recorder start before scrolling', async () => {
    const { capture, prompter, transport } = mount()
    let beginRecording!: () => void
    capture.start = vi.fn(() => new Promise<void>((resolve) => {
      beginRecording = () => {
        capture.snapshot.state = 'recording'
        resolve()
      }
    }))
    transport.toggle()
    expect(prompter.state.value).toBe('countdown')
    expect(transport.locked.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2999)
    expect(capture.start).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(prompter.state.value).toBe('starting')
    expect(nextFrame).toBeUndefined()
    beginRecording()
    await vi.advanceTimersByTimeAsync(0)
    expect(prompter.state.value).toBe('running')
    expect(nextFrame).toBeTypeOf('function')
  })

  it('does not scroll when starting the recorder fails', async () => {
    const { capture, prompter, transport } = mount()
    capture.start = vi.fn(async () => {})
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    expect(prompter.state.value).toBe('ready')
    expect(nextFrame).toBeUndefined()
    expect(transport.locked.value).toBe(false)
  })

  it('cancels preparation without ever acquiring a take', async () => {
    const { capture, prompter, transport } = mount()
    transport.toggle()
    transport.toggle()
    await vi.advanceTimersByTimeAsync(4000)
    expect(capture.start).not.toHaveBeenCalled()
    expect(prompter.state.value).toBe('ready')
    expect(transport.locked.value).toBe(false)
  })

  it('stops a late recorder start if preparation was canceled during initialization', async () => {
    const { capture, prompter, transport } = mount()
    let beginRecording!: () => void
    capture.start = vi.fn(() => new Promise<void>((resolve) => {
      beginRecording = () => {
        capture.snapshot.state = 'recording'
        resolve()
      }
    }))
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    transport.pause()
    beginRecording()
    await vi.advanceTimersByTimeAsync(0)
    expect(capture.stop).toHaveBeenCalledOnce()
    expect(prompter.state.value).toBe('ready')
    expect(nextFrame).toBeUndefined()
  })

  it('pauses and resumes both controls and keeps the segment locked while paused', async () => {
    const { capture, prompter, transport } = mount()
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    transport.toggle()
    expect(capture.snapshot.state).toBe('paused')
    expect(prompter.state.value).toBe('paused')
    expect(transport.locked.value).toBe(true)
    transport.toggle()
    expect(capture.snapshot.state).toBe('recording')
    expect(prompter.state.value).toBe('running')
    expect(capture.start).toHaveBeenCalledOnce()
    transport.finish()
    expect(capture.snapshot.state).toBe('ready')
    expect(prompter.state.value).toBe('ended')
  })

  it('keeps recording the tail after the last text until explicitly ended', async () => {
    const { capture, prompter, transport } = mount()
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    nextFrame?.(100)
    expect(prompter.state.value).toBe('ended')
    expect(capture.snapshot.state).toBe('recording')
    expect(capture.stop).not.toHaveBeenCalled()
    expect(transport.tail.value).toBe(true)
    transport.toggle()
    transport.toggle()
    expect(prompter.state.value).toBe('ended')
    expect(transport.tail.value).toBe(true)
    transport.finish()
    expect(capture.stop).toHaveBeenCalledOnce()
  })

  it('stops scrolling if recording ends unexpectedly', async () => {
    const { capture, prompter, transport } = mount()
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    capture.snapshot.state = 'idle'
    expect(prompter.state.value).toBe('ready')
    expect(nextFrame).toBeUndefined()
  })

  it('allows independent prompting without a microphone', async () => {
    const { capture, prompter, transport } = mount()
    capture.snapshot.state = 'idle'
    transport.toggle()
    expect(prompter.state.value).toBe('ready')
    transport.linked.value = false
    await vi.advanceTimersByTimeAsync(0)
    transport.toggle()
    await vi.advanceTimersByTimeAsync(3000)
    expect(prompter.state.value).toBe('running')
    expect(capture.start).not.toHaveBeenCalled()
  })
})
