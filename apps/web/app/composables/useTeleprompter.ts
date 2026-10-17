import type { Ref } from 'vue'
import type { TeleprompterState } from '../../shared/recording-transport-types'
import type { TeleprompterPreferences } from '../../shared/teleprompter-types'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'

export function useTeleprompter(reader: Ref<HTMLElement | null>, segmentId: Ref<string | undefined>) {
  const preferences = ref<TeleprompterPreferences>({ font: 48, speed: 30, countdown: true, mirror: false })
  const state = shallowRef<TeleprompterState>('ready')
  const countdown = shallowRef(0)
  const progress = shallowRef(0)
  const height = shallowRef(480)
  let frame = 0
  let timer: ReturnType<typeof setInterval> | undefined
  let previousTime = 0
  let position = 0
  let observer: ResizeObserver | undefined
  let attempt = 0
  const storageKey = 'studio-teleprompter-preferences'
  const status = computed(() => ({ ready: '准备好再开始', countdown: '准备中', starting: '正在开始录音', running: '正在提词', paused: '提词已暂停', ended: '本段已到末尾' })[state.value])
  const playLabel = computed(() => ({ ready: '开始提词', countdown: '取消准备', starting: '正在开始录音', running: '暂停提词', paused: '继续提词', ended: '再读一遍' })[state.value])

  function endPosition(): number {
    const element = reader.value
    const last = element?.querySelector('.tp-script p:last-of-type')
    return element && last ? Math.max(0, last.getBoundingClientRect().bottom - element.getBoundingClientRect().top + element.scrollTop - element.clientHeight * 0.42) : 0
  }

  function updateProgress(): void {
    const end = endPosition()
    progress.value = end ? Math.min(100, (reader.value?.scrollTop ?? 0) / end * 100) : 0
  }

  function stop(next: typeof state.value = 'paused'): void {
    attempt += 1
    cancelAnimationFrame(frame)
    clearInterval(timer)
    frame = 0
    timer = undefined
    previousTime = 0
    countdown.value = 0
    state.value = next
  }

  function reset(): void {
    stop('ready')
    if (reader.value)
      reader.value.scrollTop = 0
    position = 0
    progress.value = 0
  }

  function tick(time: number): void {
    if (state.value !== 'running' || !reader.value)
      return
    if (!previousTime)
      previousTime = time
    position += preferences.value.speed * Math.min((time - previousTime) / 1000, 0.15)
    previousTime = time
    const end = endPosition()
    reader.value.scrollTop = Math.min(position, end)
    updateProgress()
    if (position >= end) {
      progress.value = 100
      stop('ended')
    }
    else {
      frame = requestAnimationFrame(tick)
    }
  }

  function run(): void {
    countdown.value = 0
    position = reader.value?.scrollTop ?? 0
    previousTime = 0
    state.value = 'running'
    frame = requestAnimationFrame(tick)
  }

  function start(beforeRun?: () => boolean | Promise<boolean>): void {
    if (!segmentId.value)
      return
    if (state.value === 'ended')
      reset()
    const currentAttempt = ++attempt
    async function begin(): Promise<void> {
      if (!beforeRun) {
        run()
        return
      }
      state.value = 'starting'
      try {
        const ready = await beforeRun()
        if (currentAttempt !== attempt)
          return
        if (ready)
          run()
        else
          stop('ready')
      }
      catch {
        if (currentAttempt === attempt)
          stop('ready')
      }
    }
    if (state.value === 'paused' || !preferences.value.countdown) {
      void begin()
      return
    }
    state.value = 'countdown'
    countdown.value = 3
    timer = setInterval(() => {
      countdown.value -= 1
      if (!countdown.value) {
        clearInterval(timer)
        timer = undefined
        void begin()
      }
    }, 1000)
  }

  function toggle(): void {
    if (['running', 'countdown', 'starting'].includes(state.value))
      stop()
    else
      start()
  }

  onMounted(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
      if (saved && typeof saved === 'object') {
        preferences.value = {
          font: Number.isFinite(saved.font) ? Math.min(76, Math.max(30, saved.font)) : 48,
          speed: Number.isFinite(saved.speed) ? Math.min(80, Math.max(8, saved.speed)) : 30,
          countdown: typeof saved.countdown === 'boolean' ? saved.countdown : true,
          mirror: typeof saved.mirror === 'boolean' ? saved.mirror : false,
        }
      }
    }
    catch { /* Preferences are optional, including when storage is unavailable. */ }
    observer = new ResizeObserver(() => {
      height.value = reader.value?.clientHeight ?? 480
      updateProgress()
    })
    if (reader.value)
      observer.observe(reader.value)
  })
  watch(preferences, (value) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
    }
    catch { /* Reading does not depend on storage. */ }
    void nextTick(updateProgress)
  }, { deep: true })
  watch(segmentId, () => reset())
  onBeforeUnmount(() => {
    stop()
    observer?.disconnect()
  })

  return { preferences, state, countdown, progress, height, status, playLabel, start, run, toggle, reset, stop, updateProgress }
}
