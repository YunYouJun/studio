import type { RecordingTransportCapture, RecordingTransportPrompter } from '../../shared/recording-transport-types'
import { computed, shallowRef, watch } from 'vue'

export function useRecordingTransport(capture: () => RecordingTransportCapture | null, prompter: RecordingTransportPrompter) {
  const linked = shallowRef(true)
  const startingTest = shallowRef(false)
  const captureState = computed(() => capture()?.snapshot.state ?? 'idle')
  const preparing = computed(() => ['countdown', 'starting'].includes(prompter.state.value))
  const busy = computed(() => startingTest.value || !!capture()?.starting || ['recording', 'paused', 'stopping'].includes(captureState.value))
  const locked = computed(() => busy.value || preparing.value)
  const disabled = computed(() => linked.value && (startingTest.value || prompter.state.value === 'starting' || !!capture()?.starting || !['ready', 'recording', 'paused'].includes(captureState.value)))
  const playLabel = computed(() => {
    if (!linked.value)
      return prompter.playLabel.value
    if (prompter.state.value === 'countdown')
      return '取消准备'
    if (prompter.state.value === 'starting' || capture()?.starting)
      return '正在开始录音'
    if (captureState.value === 'recording')
      return '暂停提词与录音'
    if (captureState.value === 'paused')
      return '继续提词与录音'
    return captureState.value === 'ready' ? '开始正式录音' : '先连接麦克风'
  })
  const tail = computed(() => linked.value && captureState.value === 'recording' && prompter.state.value === 'ended')

  function pause(): void {
    if (linked.value && captureState.value === 'recording')
      capture()?.pause()
    prompter.stop(prompter.state.value === 'countdown' || prompter.state.value === 'starting' ? 'ready' : 'paused')
  }

  function finish(): void {
    prompter.stop('ended')
    capture()?.stop()
  }

  function startLinked(recorder: RecordingTransportCapture, purpose?: 'test'): void {
    prompter.start(async () => {
      if (purpose)
        await recorder.start(purpose)
      else
        await recorder.start()
      // Cancellation or a source change can occur while cache initialization runs.
      if (prompter.state.value !== 'starting') {
        recorder.stop()
        return false
      }
      return recorder.snapshot.state === 'recording'
    })
  }

  async function startTest(): Promise<void> {
    const recorder = capture()
    if (!recorder || captureState.value !== 'ready' || locked.value)
      return
    prompter.reset()
    if (linked.value) {
      startLinked(recorder, 'test')
      return
    }
    startingTest.value = true
    try {
      await recorder.start('test')
    }
    finally {
      startingTest.value = false
    }
  }

  function toggle(): void {
    if (!linked.value) {
      prompter.toggle()
      return
    }
    if (disabled.value)
      return
    if (prompter.state.value === 'countdown' || captureState.value === 'recording') {
      pause()
      return
    }
    const recorder = capture()
    if (!recorder)
      return
    if (captureState.value === 'paused') {
      recorder.resume()
      if (recorder.snapshot.state === 'recording') {
        if (prompter.progress.value >= 100)
          prompter.stop('ended')
        else
          prompter.run()
      }
      return
    }
    startLinked(recorder)
  }

  watch([captureState, () => capture()?.snapshot.purpose], ([state], [, previousPurpose]) => {
    if (previousPurpose === 'test' && ['idle', 'ready'].includes(state)) {
      prompter.reset()
      return
    }
    if (!linked.value)
      return
    if (state === 'paused' && prompter.state.value === 'running')
      prompter.stop()
    else if (['idle', 'ready', 'stopping'].includes(state) && ['running', 'countdown'].includes(prompter.state.value))
      prompter.stop('ready')
  }, { flush: 'sync' })
  watch(linked, () => prompter.reset())

  return { linked, preparing, busy, locked, disabled, playLabel, tail, toggle, startTest, pause, finish }
}
