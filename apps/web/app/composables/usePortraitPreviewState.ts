import type {
  PortraitDeviceId,
  PortraitDevicePreset,
  PortraitMediaItem,
  PortraitMediaKind,
  PortraitPlatformMode,
  PortraitPointVerdict,
  PortraitStressOptions,
  PortraitViewLayout,
} from '#shared/portrait-preview'
import { $fetch } from 'ofetch'
import { computed, onScopeDispose, reactive, shallowRef, watch } from 'vue'
import { PORTRAIT_DEVICE_PRESETS } from '#shared/portrait-preview'

export const PORTRAIT_PREVIEW_FPS = 30
export const PORTRAIT_PLAYBACK_RATES = [0.5, 1, 1.5] as const
export const PORTRAIT_COMPARE_MODES: readonly PortraitPlatformMode[] = ['douyin-viewer', 'douyin-owner', 'xhs-video', 'xhs-feed']

const PORTRAIT_MEDIA_ENDPOINT = '/api/portrait-preview/media'
const PORTRAIT_STREAM_ENDPOINT = '/api/portrait-preview/stream'
const DRIVE_DOWNLOAD_ENDPOINT = /^\/api\/drive\/items\/[^/?#]+\/download\?sha256=[a-f0-9]{64}$/i
const VIDEO_EXTENSION = /\.(?:mp4|webm|mov)$/i
const IMAGE_EXTENSION = /\.(?:png|jpe?g|webp)$/i
const LOCAL_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'image/png', 'image/jpeg', 'image/webp'])
const TARGET_ASPECT = 9 / 16

export interface PortraitMediaMeta {
  duration: number
  height: number
  width: number
}

export interface PortraitAspectCheck {
  label: string
  matches: boolean
}

export interface PortraitHoverReading {
  mode: PortraitPlatformMode
  verdict: PortraitPointVerdict
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b)
}

/** `mm:ss.ff` at 30 fps (frames, not centiseconds). */
export function formatPortraitTimecode(seconds: number, fps = PORTRAIT_PREVIEW_FPS): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const totalFrames = Math.floor(safe * fps + 1e-6)
  const frames = totalFrames % fps
  const totalSeconds = Math.floor(totalFrames / fps)
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}.${pad(frames)}`
}

export function formatPortraitBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0)
    return '—'
  if (size < 1024 * 1024)
    return `${(size / 1024).toFixed(0)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

export function checkPortraitAspect(width: number, height: number): PortraitAspectCheck | null {
  if (!width || !height)
    return null
  const divisor = greatestCommonDivisor(Math.round(width), Math.round(height)) || 1
  const reduced = `${Math.round(width) / divisor}:${Math.round(height) / divisor}`
  const matches = Math.abs(width / height - TARGET_ASPECT) < 0.005
  return { label: matches ? '9:16' : reduced.length > 9 ? `${(width / height).toFixed(3)}:1` : reduced, matches }
}

export function inferPortraitMediaKind(name: string, mime = ''): PortraitMediaKind | null {
  if (mime.startsWith('video/') || VIDEO_EXTENSION.test(name))
    return 'video'
  if (mime.startsWith('image/') || IMAGE_EXTENSION.test(name))
    return 'image'
  return null
}

export function isPortraitLocalMediaFile(file: Pick<File, 'name' | 'type'>): boolean {
  return LOCAL_MIME_TYPES.has(file.type) || VIDEO_EXTENSION.test(file.name) || IMAGE_EXTENSION.test(file.name)
}

/** Resolve a `?src=` value (stream URL, verified Drive download URL, or `.studio/...` path) against discovered media. */
export function resolvePortraitQuerySource(
  src: string,
  items: readonly PortraitMediaItem[],
  customLabel = '',
): PortraitMediaItem | null {
  const value = src.trim()
  if (!value)
    return null
  const encoded = `${PORTRAIT_STREAM_ENDPOINT}?path=${encodeURIComponent(value.replace(/^\/+/, ''))}`
  const match = items.find(item => item.url === value || item.url === encoded || item.name === value || item.label === value)
  if (match)
    return match

  if (DRIVE_DOWNLOAD_ENDPOINT.test(value)) {
    const label = customLabel.trim() || 'Campaign 视频母版'
    return { category: 'render', kind: 'video', label, mtimeMs: 0, name: label, size: 0, url: value }
  }

  const url = value.startsWith(PORTRAIT_STREAM_ENDPOINT) ? value : value.startsWith('.studio/') ? encoded : ''
  let name = ''
  try {
    name = decodeURIComponent(url.split('path=')[1] ?? '').split('/').pop() ?? ''
  }
  catch {
    return null
  }
  const kind = inferPortraitMediaKind(name)
  if (!url || !kind)
    return null
  return { category: url.includes('%2Fqa%2F') ? 'qa' : 'render', kind, label: customLabel.trim() || name, mtimeMs: 0, name, size: 0, url }
}

export function usePortraitPreviewState() {
  const mode = shallowRef<PortraitPlatformMode>('douyin-viewer')
  const layout = shallowRef<PortraitViewLayout>('single')
  const device = shallowRef<PortraitDeviceId>('iphone-195-9')
  const stress = reactive<PortraitStressOptions>({
    aiNotice: false,
    captionLong: false,
    chromeOpacity: 100,
    friendLikes: false,
    safeOverlay: true,
  })

  const mediaItems = shallowRef<PortraitMediaItem[]>([])
  const mediaLoading = shallowRef(false)
  const mediaError = shallowRef('')
  const localMedia = shallowRef<PortraitMediaItem | null>(null)
  const queryMedia = shallowRef<PortraitMediaItem | null>(null)
  const selectedUrl = shallowRef('')

  const activeMedia = computed<PortraitMediaItem | null>(() => {
    const url = selectedUrl.value
    if (!url)
      return null
    if (localMedia.value?.url === url)
      return localMedia.value
    if (queryMedia.value?.url === url)
      return queryMedia.value
    return mediaItems.value.find(item => item.url === url) ?? null
  })
  const isVideo = computed(() => activeMedia.value?.kind === 'video')
  const devicePreset = computed<PortraitDevicePreset>(() => PORTRAIT_DEVICE_PRESETS.find(item => item.id === device.value) ?? PORTRAIT_DEVICE_PRESETS[0]!)

  const playing = shallowRef(false)
  const currentTime = shallowRef(0)
  const duration = shallowRef(0)
  const playbackRate = shallowRef<number>(1)
  const muted = shallowRef(true)
  const mediaMeta = shallowRef<PortraitMediaMeta | null>(null)
  const hover = shallowRef<PortraitHoverReading | null>(null)
  const aspect = computed(() => mediaMeta.value ? checkPortraitAspect(mediaMeta.value.width, mediaMeta.value.height) : null)

  let refreshRequest = 0

  async function refreshMedia(): Promise<void> {
    const request = ++refreshRequest
    mediaLoading.value = true
    mediaError.value = ''
    try {
      const items = await $fetch<PortraitMediaItem[]>(PORTRAIT_MEDIA_ENDPOINT)
      if (request !== refreshRequest)
        return
      mediaItems.value = items
      if (!selectedUrl.value && items[0])
        selectedUrl.value = items[0].url
    }
    catch (error) {
      if (request === refreshRequest)
        mediaError.value = error instanceof Error ? `读取 .studio 素材失败：${error.message}` : '读取 .studio 素材失败'
    }
    finally {
      if (request === refreshRequest)
        mediaLoading.value = false
    }
  }

  function revokeLocalMedia(): void {
    if (localMedia.value && typeof URL !== 'undefined')
      URL.revokeObjectURL(localMedia.value.url)
    localMedia.value = null
  }

  function setLocalFile(file: File): boolean {
    const kind = inferPortraitMediaKind(file.name, file.type)
    if (!kind || !isPortraitLocalMediaFile(file)) {
      mediaError.value = `不支持的文件：${file.name}。请使用 MP4 / WebM / MOV / PNG / JPG / WebP。`
      return false
    }
    revokeLocalMedia()
    const url = URL.createObjectURL(file)
    localMedia.value = { category: 'local', kind, label: file.name, mtimeMs: file.lastModified, name: file.name, size: file.size, url }
    selectedUrl.value = url
    mediaError.value = ''
    return true
  }

  function applyQuerySource(src: string, customLabel = ''): boolean {
    const item = resolvePortraitQuerySource(src, mediaItems.value, customLabel)
    if (!item)
      return false
    if (!mediaItems.value.includes(item))
      queryMedia.value = item
    selectedUrl.value = item.url
    return true
  }

  function selectMedia(url: string): void {
    selectedUrl.value = url
  }

  function setMediaMeta(meta: PortraitMediaMeta): void {
    mediaMeta.value = meta
    if (Number.isFinite(meta.duration) && meta.duration > 0)
      duration.value = meta.duration
  }

  watch(selectedUrl, () => {
    playing.value = false
    currentTime.value = 0
    duration.value = 0
    mediaMeta.value = null
    hover.value = null
  })

  onScopeDispose(revokeLocalMedia)

  return {
    activeMedia,
    applyQuerySource,
    aspect,
    currentTime,
    device,
    devicePreset,
    duration,
    hover,
    isVideo,
    layout,
    localMedia,
    mediaError,
    mediaItems,
    mediaLoading,
    mediaMeta,
    mode,
    muted,
    playbackRate,
    playing,
    queryMedia,
    refreshMedia,
    selectMedia,
    selectedUrl,
    setLocalFile,
    setMediaMeta,
    stress,
  }
}

export type PortraitPreviewState = ReturnType<typeof usePortraitPreviewState>
