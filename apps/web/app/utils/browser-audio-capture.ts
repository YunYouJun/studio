import type { RecordingCaptureCallbacks, RecordingCapturePlatform, RecordingCaptureSnapshot, RecordingCaptureSource } from '../../shared/recording-capture-types'
import { RECORDING_TEST_DURATION_MS } from '../../shared/recording-capture-constants'

export function recordingErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return '未获得麦克风权限。请在浏览器中允许此页面使用麦克风，再连接一次。'
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return '找不到所选麦克风。请检查手机连接，再重新选择设备。'
  if (name === 'NotReadableError')
    return '麦克风暂时无法使用。请停止其他软件的录音，再连接一次。'
  return '录音连接失败，请检查设备和浏览器后重试。'
}

export function recordingExtension(mimeType: string): string {
  if (mimeType.includes('mp4'))
    return 'm4a'
  if (mimeType.includes('ogg'))
    return 'ogg'
  if (mimeType.includes('webm'))
    return 'webm'
  if (mimeType.includes('wav'))
    return 'wav'
  if (mimeType.includes('mpeg'))
    return 'mp3'
  if (mimeType.includes('aac'))
    return 'aac'
  if (mimeType.includes('flac'))
    return 'flac'
  return 'bin'
}

/** Capture stays in the browser. Studio import remains a separate, version-checked action. */
export class BrowserAudioCapture {
  private snapshot: RecordingCaptureSnapshot = { state: 'idle', devices: [], deviceId: '', deviceLabel: '' }
  private stream?: MediaStream
  private recorder?: MediaRecorder
  private request = 0
  private deviceRequest = 0
  private disposed = false
  private chunks: Blob[] = []
  private source?: RecordingCaptureSource
  private recordedAt = ''
  private sessionId = ''
  private deviceLabel = ''
  private deviceId = ''
  private elapsed = 0
  private runningSince = 0
  private testTimer?: ReturnType<typeof setTimeout>

  constructor(private platform: RecordingCapturePlatform, private callbacks: RecordingCaptureCallbacks) {}

  get current(): RecordingCaptureSnapshot { return this.snapshot }
  get currentStream(): MediaStream | undefined { return this.stream }
  get durationMs(): number {
    return this.elapsed + (this.snapshot.state === 'recording' ? this.platform.now() - this.runningSince : 0)
  }

  private update(change: Partial<RecordingCaptureSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change }
    if (['idle', 'connecting', 'ready'].includes(this.snapshot.state))
      this.snapshot.purpose = undefined
    if (!this.disposed)
      this.callbacks.change(this.snapshot)
  }

  private clearTestTimer(): void {
    clearTimeout(this.testTimer)
    this.testTimer = undefined
  }

  private scheduleTestStop(): void {
    this.clearTestTimer()
    if (this.source?.purpose !== 'test' || this.snapshot.state !== 'recording')
      return
    const remaining = RECORDING_TEST_DURATION_MS - this.durationMs
    if (remaining <= 0) {
      this.stop()
      return
    }
    // Recheck the monotonic capture clock when fired; paused time never counts.
    this.testTimer = setTimeout(() => this.scheduleTestStop(), remaining)
  }

  private release(): void {
    for (const track of this.stream?.getTracks() ?? []) {
      track.removeEventListener('ended', this.onTrackEnded)
      track.stop()
    }
    this.stream = undefined
  }

  private onTrackEnded = (): void => {
    this.callbacks.error('麦克风已断开，已录片段会保留在下方。')
    if (this.recorder)
      this.stop()
    this.release()
    if (this.snapshot.state !== 'stopping')
      this.update({ state: 'idle', deviceId: '', deviceLabel: '' })
  }

  async connect(deviceId?: string): Promise<void> {
    if (['recording', 'paused', 'stopping'].includes(this.snapshot.state))
      return
    const request = ++this.request
    ++this.deviceRequest
    this.update({ state: 'connecting', devicesState: this.snapshot.devicesState === 'refreshing' ? 'unknown' : this.snapshot.devicesState })
    let candidate: MediaStream | undefined
    try {
      candidate = await this.platform.getUserMedia({
        audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      })
      if (this.disposed || request !== this.request) {
        candidate.getTracks().forEach(track => track.stop())
        return
      }
      const track = candidate.getAudioTracks()[0]
      if (!track || track.readyState !== 'live')
        throw new DOMException('Missing audio track', 'NotFoundError')
      // Validate the replacement before releasing an already working microphone.
      this.release()
      this.stream = candidate
      track.addEventListener('ended', this.onTrackEnded)
      this.update({
        state: 'ready',
        deviceId: track.getSettings().deviceId ?? deviceId ?? '',
        deviceLabel: track.label || '已连接的麦克风',
      })
      await this.refreshDevices()
    }
    catch (error) {
      if (this.disposed || request !== this.request)
        return
      candidate?.getTracks().forEach(track => track.stop())
      this.callbacks.error(recordingErrorMessage(error))
      this.update({ state: this.stream ? 'ready' : 'idle' })
    }
  }

  /** Enumerate only: a refresh or devicechange must never acquire or switch a microphone. */
  async refreshDevices(): Promise<void> {
    if (this.disposed)
      return
    const request = ++this.deviceRequest
    this.update({ devicesState: 'refreshing', devicesError: '' })
    try {
      const devices = await this.platform.enumerateDevices()
      if (this.disposed || request !== this.deviceRequest)
        return
      this.update({
        devices: devices.filter(device => device.kind === 'audioinput' && device.deviceId).map((device, index) => ({ value: device.deviceId, label: device.label || `麦克风 ${index + 1}` })),
        devicesState: 'ready',
        devicesError: '',
      })
    }
    catch {
      if (this.disposed || request !== this.deviceRequest)
        return
      this.update({ devicesState: 'error', devicesError: '暂时无法刷新麦克风列表，已保留上次列表和当前连接。请稍后重试。' })
    }
  }

  start(source: RecordingCaptureSource, sessionId: string = crypto.randomUUID()): void {
    if (this.snapshot.state !== 'ready' || !this.stream)
      return
    try {
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => this.platform.isTypeSupported(type))
      const recorder = this.platform.createRecorder(this.stream, mimeType ? { mimeType } : undefined)
      this.recorder = recorder
      this.chunks = []
      this.source = { ...source }
      this.sessionId = sessionId
      this.deviceLabel = this.snapshot.deviceLabel
      this.deviceId = this.snapshot.deviceId
      this.recordedAt = new Date().toISOString()
      this.elapsed = 0
      this.runningSince = this.platform.now()
      recorder.ondataavailable = (event) => {
        if (event.data.size) {
          this.chunks.push(event.data)
          this.callbacks.chunk?.({
            id: this.sessionId,
            index: this.chunks.length - 1,
            blob: event.data,
            mimeType: recorder.mimeType || event.data.type || 'application/octet-stream',
            durationMs: this.durationMs,
            recordedAt: this.recordedAt,
            deviceLabel: this.deviceLabel,
            deviceId: this.deviceId,
            source: { ...this.source! },
          })
        }
      }
      recorder.onerror = () => {
        this.callbacks.error('录音遇到错误，正在保留已录片段。请试听后决定是否重录。')
        this.stop()
      }
      recorder.onstop = () => {
        this.clearTestTimer()
        // A recorder may stop itself (device loss/error) before the UI requests stop.
        if (this.snapshot.state === 'recording')
          this.elapsed += this.platform.now() - this.runningSince
        const type = recorder.mimeType || this.chunks[0]?.type || 'application/octet-stream'
        const blob = new Blob(this.chunks, { type })
        if (blob.size && this.source) {
          this.callbacks.complete({
            id: this.sessionId,
            blob,
            mimeType: type,
            durationMs: this.elapsed,
            recordedAt: this.recordedAt,
            deviceLabel: this.deviceLabel,
            deviceId: this.deviceId,
            source: this.source,
          })
        }
        else if (!this.disposed) {
          this.callbacks.error('没有收到有效的录音数据，请重新录一段。')
        }
        if (!blob.size)
          this.callbacks.empty?.(this.sessionId)
        this.recorder = undefined
        this.chunks = []
        const connected = this.stream?.getAudioTracks().some(track => track.readyState === 'live')
        this.update(connected ? { state: 'ready' } : { state: 'idle', deviceId: '', deviceLabel: '' })
      }
      recorder.start(1000)
      this.update({ state: 'recording', purpose: this.source.purpose })
      this.scheduleTestStop()
    }
    catch (error) {
      this.clearTestTimer()
      this.recorder = undefined
      this.callbacks.error(recordingErrorMessage(error))
      this.update({ state: 'ready' })
    }
  }

  pause(): void {
    if (this.snapshot.state !== 'recording')
      return
    try {
      this.recorder?.pause()
      this.clearTestTimer()
      this.elapsed += this.platform.now() - this.runningSince
      this.update({ state: 'paused' })
    }
    catch {
      this.callbacks.error('无法暂停录音，正在保留已录片段。请试听后重录。')
      this.stop()
    }
  }

  resume(): void {
    if (this.snapshot.state !== 'paused')
      return
    try {
      this.recorder?.resume()
      this.runningSince = this.platform.now()
      this.update({ state: 'recording' })
      this.scheduleTestStop()
    }
    catch {
      this.callbacks.error('无法继续录音，正在保留已录片段。请试听后重录。')
      this.stop()
    }
  }

  stop(): void {
    this.clearTestTimer()
    if (!this.recorder || !['recording', 'paused'].includes(this.snapshot.state))
      return
    if (this.snapshot.state === 'recording')
      this.elapsed += this.platform.now() - this.runningSince
    this.update({ state: 'stopping' })
    if (this.recorder.state !== 'inactive')
      this.recorder.stop()
  }

  disconnect(): void {
    if (['recording', 'paused', 'stopping'].includes(this.snapshot.state))
      return
    ++this.request
    ++this.deviceRequest
    this.release()
    this.update({ state: 'idle', deviceId: '', deviceLabel: '', devicesState: this.snapshot.devicesState === 'refreshing' ? 'unknown' : this.snapshot.devicesState })
  }

  dispose(): void {
    this.clearTestTimer()
    if (this.snapshot.state === 'recording')
      this.elapsed += this.platform.now() - this.runningSince
    this.update({ state: 'stopping' })
    this.disposed = true
    ++this.request
    ++this.deviceRequest
    if (this.recorder && this.recorder.state !== 'inactive')
      this.recorder.stop()
    this.release()
  }
}
