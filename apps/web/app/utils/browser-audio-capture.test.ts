import type { CapturedRecording, RecordingCaptureChunk, RecordingCapturePlatform, RecordingCaptureSource } from '../../shared/recording-capture-types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RECORDING_TEST_DURATION_MS } from '../../shared/recording-capture-constants'
import { BrowserAudioCapture, recordingExtension } from './browser-audio-capture'

class FakeTrack extends EventTarget {
  readyState = 'live'
  label = 'iPhone microphone'
  stop = vi.fn(() => { this.readyState = 'ended' })
  getSettings = () => ({ deviceId: 'iphone' })
  end(): void {
    this.readyState = 'ended'
    this.dispatchEvent(new Event('ended'))
  }
}

class FakeRecorder {
  state = 'inactive'
  mimeType = 'audio/mp4'
  ondataavailable?: (event: BlobEvent) => void
  onstop?: () => void
  onerror?: () => void
  start = vi.fn(() => { this.state = 'recording' })
  pause = vi.fn(() => { this.state = 'paused' })
  resume = vi.fn(() => { this.state = 'recording' })
  stop = vi.fn(() => {
    this.state = 'inactive'
    queueMicrotask(() => {
      this.data('final')
      this.onstop?.()
    })
  })

  data(text: string): void { this.ondataavailable?.({ data: new Blob([text], { type: this.mimeType }) } as BlobEvent) }
}

const source: RecordingCaptureSource = { label: '飞书主稿 687', revision: 687, contentHash: 'source-687', role: 'author' }

function setup() {
  const track = new FakeTrack()
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream
  const recorders: FakeRecorder[] = []
  let time = 0
  const completed: CapturedRecording[] = []
  const chunks: RecordingCaptureChunk[] = []
  const error = vi.fn()
  const platform: RecordingCapturePlatform = {
    getUserMedia: vi.fn(async () => stream),
    enumerateDevices: async () => [{ kind: 'audioinput', deviceId: 'iphone', label: track.label }] as MediaDeviceInfo[],
    isTypeSupported: type => type === 'audio/mp4',
    createRecorder: vi.fn(() => {
      const recorder = new FakeRecorder()
      recorders.push(recorder)
      return recorder as unknown as MediaRecorder
    }),
    now: () => time,
  }
  const capture = new BrowserAudioCapture(platform, { change: vi.fn(), complete: value => completed.push(value), chunk: value => chunks.push(value), error })
  return {
    capture,
    platform,
    track,
    stream,
    recorders,
    completed,
    chunks,
    error,
    advance: (ms: number) => { time += ms },
  }
}

describe('browser audio capture', () => {
  describe('timed microphone test', () => {
    function timedSetup() {
      vi.useFakeTimers()
      const test = setup()
      test.platform.now = () => Date.now()
      return test
    }

    afterEach(() => vi.useRealTimers())

    it('automatically saves at 20 seconds of recorded audio and clears the active purpose', async () => {
      const test = timedSetup()
      await test.capture.connect()
      const selected: RecordingCaptureSource = { ...source, purpose: 'test' }
      test.capture.start(selected)
      selected.purpose = undefined
      expect(test.capture.current).toMatchObject({ state: 'recording', purpose: 'test' })
      await vi.advanceTimersByTimeAsync(RECORDING_TEST_DURATION_MS - 1)
      expect(test.recorders[0]!.stop).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(test.recorders[0]!.stop).toHaveBeenCalledOnce()
      expect(test.completed[0]).toMatchObject({ durationMs: RECORDING_TEST_DURATION_MS, source: { purpose: 'test' } })
      expect(await test.completed[0]!.blob.text()).toBe('final')
      expect(test.capture.current.state).toBe('ready')
      expect(test.capture.current.purpose).toBeUndefined()
      expect(vi.getTimerCount()).toBe(0)
      test.capture.dispose()
    })

    it('excludes a long pause and resumes with only the remaining test time', async () => {
      const test = timedSetup()
      await test.capture.connect()
      test.capture.start({ ...source, purpose: 'test' })
      await vi.advanceTimersByTimeAsync(7000)
      test.capture.pause()
      expect(test.capture.current).toMatchObject({ state: 'paused', purpose: 'test' })
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(test.capture.durationMs).toBe(7000)
      expect(test.recorders[0]!.stop).not.toHaveBeenCalled()
      test.capture.resume()
      await vi.advanceTimersByTimeAsync(12_999)
      expect(test.capture.current.state).toBe('recording')
      await vi.advanceTimersByTimeAsync(1)
      expect(test.completed[0]!.durationMs).toBe(RECORDING_TEST_DURATION_MS)
      expect(test.capture.current.purpose).toBeUndefined()
      expect(vi.getTimerCount()).toBe(0)
      test.capture.dispose()
    })

    it('allows an early manual finish without limiting the next ordinary recording', async () => {
      const test = timedSetup()
      await test.capture.connect()
      test.capture.start({ ...source, purpose: 'test' })
      await vi.advanceTimersByTimeAsync(5000)
      test.capture.stop()
      expect(test.capture.current).toMatchObject({ state: 'stopping', purpose: 'test' })
      await vi.advanceTimersByTimeAsync(0)
      expect(test.completed[0]!.durationMs).toBe(5000)
      expect(vi.getTimerCount()).toBe(0)
      test.capture.start(source)
      expect(test.capture.current.purpose).toBeUndefined()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(test.capture.current.state).toBe('recording')
      expect(test.recorders[1]!.stop).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
      test.capture.dispose()
      await vi.advanceTimersByTimeAsync(0)
    })

    it.each(['dispose', 'native-stop'] as const)('cleans its timer on %s without discarding captured data', async (action) => {
      const test = timedSetup()
      await test.capture.connect()
      test.capture.start({ ...source, purpose: 'test' })
      await vi.advanceTimersByTimeAsync(3000)
      test.recorders[0]!.data('before-stop')
      if (action === 'dispose') {
        test.capture.dispose()
        await vi.advanceTimersByTimeAsync(0)
      }
      else {
        test.recorders[0]!.state = 'inactive'
        test.recorders[0]!.onstop?.()
      }
      expect(vi.getTimerCount()).toBe(0)
      expect(test.completed[0]).toMatchObject({ durationMs: 3000, source: { purpose: 'test' } })
      expect(await test.completed[0]!.blob.text()).toContain('before-stop')
      expect(test.capture.current.purpose).toBeUndefined()
      await vi.advanceTimersByTimeAsync(RECORDING_TEST_DURATION_MS)
      expect(test.completed).toHaveLength(1)
      test.capture.dispose()
    })

    it('does not leave a test purpose or timer behind after recorder startup fails', async () => {
      const test = timedSetup()
      await test.capture.connect()
      test.platform.createRecorder = () => {
        throw new DOMException('Cannot start recorder', 'NotSupportedError')
      }
      test.capture.start({ ...source, purpose: 'test' })
      expect(test.capture.current.state).toBe('ready')
      expect(test.capture.current.purpose).toBeUndefined()
      expect(vi.getTimerCount()).toBe(0)
      test.capture.dispose()
    })
  })

  it('refreshes only the device list without requesting microphone or camera access', async () => {
    const test = setup()
    await test.capture.refreshDevices()
    expect(test.platform.getUserMedia).not.toHaveBeenCalled()
    expect(test.capture.current).toMatchObject({ state: 'idle', devicesState: 'ready', devices: [{ value: 'iphone', label: 'iPhone microphone' }] })
    await test.capture.connect('iphone')
    expect(test.platform.getUserMedia).toHaveBeenCalledWith({ audio: { deviceId: { exact: 'iphone' }, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false })
    test.capture.dispose()
  })

  it('keeps the most recent refresh when an older result arrives later', async () => {
    const test = setup()
    const pending: ((devices: MediaDeviceInfo[]) => void)[] = []
    test.platform.enumerateDevices = () => new Promise((resolve) => {
      pending.push(resolve)
    })
    const first = test.capture.refreshDevices()
    const second = test.capture.refreshDevices()
    pending[1]!([{ kind: 'audioinput', deviceId: 'new', label: 'New iPhone' }] as MediaDeviceInfo[])
    await second
    pending[0]!([{ kind: 'audioinput', deviceId: 'old', label: 'Old iPhone' }] as MediaDeviceInfo[])
    await first
    expect(test.capture.current.devices).toEqual([{ value: 'new', label: 'New iPhone' }])
    expect(test.capture.current.devicesState).toBe('ready')
  })

  it('keeps a working stream and the previous list when enumeration fails', async () => {
    const test = setup()
    await test.capture.connect()
    const devices = test.capture.current.devices
    test.platform.enumerateDevices = async () => {
      throw new DOMException('Unavailable', 'NotReadableError')
    }
    await test.capture.refreshDevices()
    expect(test.capture.current.devices).toEqual(devices)
    expect(test.capture.current).toMatchObject({ state: 'ready', deviceId: 'iphone', devicesState: 'error' })
    expect(test.capture.current.devicesError).toContain('已保留上次列表')
    expect(test.capture.currentStream).toBe(test.stream)
    expect(test.track.stop).not.toHaveBeenCalled()
    test.capture.dispose()
  })

  it('does not replace or interrupt a recording when refreshing devices', async () => {
    const test = setup()
    await test.capture.connect()
    test.capture.start(source)
    test.platform.enumerateDevices = async () => []
    await test.capture.refreshDevices()
    await test.capture.connect('another-microphone')
    expect(test.capture.current).toMatchObject({ state: 'recording', deviceId: 'iphone', devices: [] })
    expect(test.capture.currentStream).toBe(test.stream)
    expect(test.platform.getUserMedia).toHaveBeenCalledOnce()
    expect(test.recorders[0]!.stop).not.toHaveBeenCalled()
    test.capture.dispose()
    await Promise.resolve()
    expect(test.completed[0]?.deviceId).toBe('iphone')
  })

  it('retains the old microphone if the requested replacement has no usable track', async () => {
    const test = setup()
    await test.capture.connect()
    const failedTrack = new FakeTrack()
    failedTrack.readyState = 'ended'
    const replacement = { getTracks: () => [failedTrack], getAudioTracks: () => [failedTrack] } as unknown as MediaStream
    test.platform.getUserMedia = async () => replacement
    await test.capture.connect('missing')
    expect(test.capture.currentStream).toBe(test.stream)
    expect(test.capture.current).toMatchObject({ state: 'ready', deviceId: 'iphone' })
    expect(test.track.stop).not.toHaveBeenCalled()
    expect(failedTrack.stop).toHaveBeenCalledOnce()
    expect(test.error).toHaveBeenCalledWith(expect.stringContaining('找不到所选麦克风'))
    test.capture.dispose()
  })

  it('ignores a stale enumeration failure after a newer successful refresh', async () => {
    const test = setup()
    let fail!: (error: Error) => void
    test.platform.enumerateDevices = () => new Promise((_resolve, reject) => {
      fail = reject
    })
    const stale = test.capture.refreshDevices()
    test.platform.enumerateDevices = async () => [{ kind: 'audioinput', deviceId: 'new', label: 'New microphone' }] as MediaDeviceInfo[]
    await test.capture.refreshDevices()
    fail(new Error('Late failure'))
    await stale
    expect(test.capture.current).toMatchObject({ devicesState: 'ready', devicesError: '', devices: [{ value: 'new', label: 'New microphone' }] })
  })

  it('journals individual chunks under a stable session and still saves the final event after teardown', async () => {
    const test = setup()
    await test.capture.connect()
    const original = { ...source, segmentId: 'opening', segmentTitle: '开场', takeNumber: 2 }
    test.capture.start(original, 'stable-session')
    original.segmentId = 'later'
    test.advance(1000)
    test.recorders[0]!.data('first')
    test.advance(1000)
    test.recorders[0]!.data('second')
    test.capture.dispose()
    await Promise.resolve()
    expect(test.chunks.map(chunk => [chunk.id, chunk.index, chunk.durationMs])).toEqual([
      ['stable-session', 0, 1000],
      ['stable-session', 1, 2000],
      ['stable-session', 2, 2000],
    ])
    expect(await Promise.all(test.chunks.map(chunk => chunk.blob.text()))).toEqual(['first', 'second', 'final'])
    expect(test.completed[0]).toMatchObject({ id: 'stable-session', durationMs: 2000, source: { segmentId: 'opening', takeNumber: 2 } })
    expect(await test.completed[0]!.blob.text()).toBe('firstsecondfinal')
  })
  it('does not mislabel unknown default recorder formats as WebM', () => {
    expect(recordingExtension('application/octet-stream')).toBe('bin')
    expect(recordingExtension('audio/wav')).toBe('wav')
    expect(recordingExtension('audio/mpeg')).toBe('mp3')
  })

  it.each(['pause', 'resume'] as const)('preserves received chunks when %s fails', async (action) => {
    const test = setup()
    await test.capture.connect()
    test.capture.start(source)
    test.advance(800)
    if (action === 'resume')
      test.capture.pause()
    const recorder = test.recorders[0]!
    recorder[action].mockImplementation(() => {
      throw new DOMException('Recorder state changed', 'InvalidStateError')
    })
    test.capture[action]()
    await Promise.resolve()
    expect(test.completed[0]!.durationMs).toBe(800)
    expect(await test.completed[0]!.blob.text()).toBe('final')
    expect(test.error).toHaveBeenCalledWith(expect.stringContaining('保留已录片段'))
    test.capture.dispose()
  })

  it('keeps final chunks and source snapshot, excludes paused time, and keeps multiple takes', async () => {
    const test = setup()
    await test.capture.connect()
    expect(test.capture.current).toMatchObject({ state: 'ready', deviceId: 'iphone', deviceLabel: 'iPhone microphone' })
    const original = { ...source }
    test.capture.start(original)
    original.contentHash = 'later-revision'
    const recorder = test.recorders[0]!
    recorder.data('first')
    test.advance(1200)
    test.capture.pause()
    test.advance(8000)
    expect(test.capture.durationMs).toBe(1200)
    test.capture.resume()
    test.advance(800)
    test.capture.stop()
    expect(test.capture.current.state).toBe('stopping')
    await Promise.resolve()
    expect(test.capture.current.state).toBe('ready')
    expect(test.completed[0]).toMatchObject({ durationMs: 2000, mimeType: 'audio/mp4', source })
    expect(await test.completed[0]!.blob.text()).toBe('firstfinal')
    expect(recordingExtension(test.completed[0]!.mimeType)).toBe('m4a')
    test.capture.start(source)
    test.advance(500)
    test.capture.stop()
    await Promise.resolve()
    expect(test.completed).toHaveLength(2)
    expect(test.completed[1]!.durationMs).toBe(500)
    expect(test.completed[0]!.id).not.toBe(test.completed[1]!.id)
    test.capture.dispose()
  })

  it.each(['disconnect', 'dispose'] as const)('releases late permissions after %s', async (action) => {
    const test = setup()
    let resolve!: (stream: MediaStream) => void
    test.platform.getUserMedia = () => new Promise((done) => {
      resolve = done
    })
    const connecting = test.capture.connect()
    expect(test.capture.current.state).toBe('connecting')
    test.capture[action]()
    resolve(test.stream)
    await connecting
    expect(test.track.stop).toHaveBeenCalledOnce()
    expect(test.capture.currentStream).toBeUndefined()
  })

  it('reports denied permission and remains retryable', async () => {
    const test = setup()
    test.platform.getUserMedia = async () => {
      throw new DOMException('Denied', 'NotAllowedError')
    }
    await test.capture.connect()
    expect(test.capture.current.state).toBe('idle')
    expect(test.error).toHaveBeenCalledWith(expect.stringContaining('麦克风权限'))
    test.platform.getUserMedia = async () => test.stream
    await test.capture.connect()
    expect(test.capture.current.state).toBe('ready')
    test.capture.dispose()
  })

  it('flushes a disconnected microphone and releases device resources', async () => {
    const test = setup()
    await test.capture.connect()
    test.capture.start(source)
    test.recorders[0]!.data('before disconnect')
    test.advance(2300)
    test.track.end()
    await Promise.resolve()
    expect(test.completed[0]).toMatchObject({ durationMs: 2300, deviceLabel: 'iPhone microphone' })
    expect(await test.completed[0]!.blob.text()).toBe('before disconnectfinal')
    expect(test.capture.current).toMatchObject({ state: 'idle', deviceId: '', deviceLabel: '' })
    expect(test.track.stop).toHaveBeenCalledOnce()
  })

  it('handles a native recorder error after it has already become inactive', async () => {
    const test = setup()
    await test.capture.connect()
    test.capture.start(source)
    const recorder = test.recorders[0]!
    test.advance(1800)
    recorder.state = 'inactive'
    recorder.onerror?.()
    recorder.data('survived')
    recorder.onstop?.()
    expect(test.completed[0]!.durationMs).toBe(1800)
    expect(recorder.stop).not.toHaveBeenCalled()
    expect(test.error).toHaveBeenCalledWith(expect.stringContaining('保留已录片段'))
    test.capture.dispose()
  })

  it('does not produce a downloadable take without audio data', async () => {
    const test = setup()
    await test.capture.connect()
    test.capture.start(source)
    test.recorders[0]!.stop.mockImplementation(() => {
      test.recorders[0]!.state = 'inactive'
      test.recorders[0]!.onstop?.()
    })
    test.capture.stop()
    expect(test.completed).toHaveLength(0)
    expect(test.error).toHaveBeenCalledWith(expect.stringContaining('有效的录音数据'))
    test.capture.dispose()
  })
})
