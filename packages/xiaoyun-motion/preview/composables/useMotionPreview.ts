import type { ShallowRef } from 'vue'
import type { XiaoyunMotion } from '../../src/types'
import type { MotionFeature, MotionTuning, PreviewStageHandle } from '../types'
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { parseMotion } from '../../src/schema'

/** Coordinate validated drafts, file conflict checks and the review-only playback clock. */
export function useMotionPreview(stage: Readonly<ShallowRef<PreviewStageHandle | null>>) {
  const motion = shallowRef<XiaoyunMotion | null>(null)
  const source = shallowRef('')
  const renderVersion = ref(0)
  const json = ref('')
  const position = ref(0)
  const playing = ref(false)
  const ready = ref(false)
  const updating = ref(false)
  const saving = ref(false)
  const closeup = ref(false)
  const previewSpeed = ref('1')
  const status = ref('正在加载动作…')
  const error = ref('')
  const savedFingerprint = ref('')
  const duration = computed(() => motion.value ? motion.value.duration / motion.value.speed : 9)
  const dirty = computed(() => !!motion.value && JSON.stringify(motion.value) !== savedFingerprint.value)
  const busy = computed(() => updating.value || saving.value)
  let baseHash = ''
  let revision = 0
  let controller: AbortController | undefined
  let frame = 0
  let last = 0
  let pendingStatus = ''

  async function request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<Response> {
    const response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Xiaoyun-Preview': '1' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
    if (!response.ok) {
      const result = await response.json() as { error?: string }
      throw new Error(result.error || '请求失败')
    }
    return response
  }

  function report(cause: unknown): void {
    if (cause instanceof DOMException && cause.name === 'AbortError')
      return
    error.value = cause instanceof Error ? cause.message : String(cause)
  }

  function pause(): void {
    playing.value = false
    cancelAnimationFrame(frame)
  }

  function seek(value: number): void {
    pause()
    if (!Number.isFinite(value))
      return
    position.value = Math.max(0, Math.min(duration.value, value))
    stage.value?.seek(position.value)
  }

  function tick(now: number): void {
    if (!playing.value || !ready.value)
      return
    position.value = Math.min(duration.value, position.value + (now - last) / 1000 * Number(previewSpeed.value))
    last = now
    stage.value?.seek(position.value)
    if (position.value >= duration.value)
      pause()
    else
      frame = requestAnimationFrame(tick)
  }

  function play(): void {
    if (!ready.value || busy.value)
      return
    if (position.value >= duration.value)
      seek(0)
    playing.value = true
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function togglePlay(): void {
    if (playing.value)
      pause()
    else
      play()
  }

  function restart(): void {
    seek(0)
    play()
  }

  async function preview(input: unknown, message: string, savedHash?: string): Promise<void> {
    const candidate = parseMotion(input)
    const current = ++revision
    controller?.abort()
    controller = new AbortController()
    pause()
    updating.value = true
    error.value = ''
    try {
      const response = await request('/composition', 'POST', candidate, controller.signal)
      const html = await response.text()
      if (current !== revision)
        return
      ready.value = false
      motion.value = candidate
      json.value = JSON.stringify(candidate, null, 2)
      position.value = savedHash ? 0 : Math.min(position.value, duration.value)
      if (savedHash) {
        baseHash = savedHash
        savedFingerprint.value = JSON.stringify(candidate)
      }
      pendingStatus = message
      source.value = html
      renderVersion.value++
      status.value = '正在载入预览…'
    }
    finally {
      if (current === revision)
        updating.value = false
    }
  }

  function stageReady(): void {
    ready.value = true
    stage.value?.seek(position.value)
    stage.value?.zoom(closeup.value)
    status.value = pendingStatus
  }

  async function reload(): Promise<void> {
    if (busy.value)
      return
    try {
      updating.value = true
      const result = await (await request('/state')).json() as { motion: unknown, hash: string }
      await preview(result.motion, '已载入当前动作文件', result.hash)
    }
    catch (cause) {
      report(cause)
    }
    finally {
      updating.value = false
    }
  }

  async function setFeature(feature: MotionFeature, enabled: boolean): Promise<void> {
    if (!motion.value || busy.value)
      return
    try {
      await preview({ ...motion.value, [feature]: { ...motion.value[feature], enabled } }, '预览已更新')
    }
    catch (cause) {
      report(cause)
    }
  }

  async function tune(change: MotionTuning): Promise<void> {
    if (!motion.value || busy.value)
      return
    const current = motion.value
    try {
      await preview({
        ...current,
        speed: change.speed ?? current.speed,
        sway: { ...current.sway, intensity: change.intensity ?? current.sway.intensity, ease: change.ease ?? current.sway.ease },
      }, '预览已更新')
    }
    catch (cause) {
      report(cause)
    }
  }

  async function applyJson(): Promise<void> {
    if (busy.value)
      return
    try {
      await preview(JSON.parse(json.value), 'JSON 已通过校验，预览已更新')
    }
    catch (cause) {
      report(cause)
    }
  }

  async function save(): Promise<void> {
    if (!motion.value || busy.value || !dirty.value)
      return
    const snapshot = motion.value
    saving.value = true
    error.value = ''
    try {
      const result = await (await request('/config', 'PUT', { motion: snapshot, expectedHash: baseHash })).json() as { hash: string }
      baseHash = result.hash
      savedFingerprint.value = JSON.stringify(snapshot)
      status.value = '微调已保存'
    }
    catch (cause) {
      report(cause)
    }
    finally {
      saving.value = false
    }
  }

  function download(): void {
    if (!motion.value)
      return
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(motion.value, null, 2)}\n`], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'xiaoyun-motion.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  onMounted(reload)
  onUnmounted(() => {
    ++revision
    controller?.abort()
    pause()
  })

  return { motion, source, renderVersion, json, position, duration, playing, ready, busy, saving, closeup, previewSpeed, status, error, dirty, stageReady, seek, togglePlay, restart, reload, setFeature, tune, applyJson, save, download }
}
