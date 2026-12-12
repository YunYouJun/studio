/**
 * Shared Portrait Preview contract (9:16 vertical master, Douyin / Xiaohongshu).
 *
 * The preview uses three content regions for the 9:16 layout on a
 * 1080×1920 canvas. Keep this file free of runtime dependencies so both the
 * Nuxt app and Nitro server routes can import it.
 */

export type PortraitPlatformMode = 'douyin-viewer' | 'douyin-owner' | 'xhs-video' | 'xhs-feed'
export type PortraitDeviceId = 'iphone-195-9' | 'android-20-9' | 'standard-9-16'
export type PortraitViewLayout = 'single' | 'compare'
export type PortraitMediaKind = 'video' | 'image'

export interface PortraitMediaItem {
  category: 'render' | 'qa' | 'local'
  kind: PortraitMediaKind
  label: string
  mtimeMs: number
  name: string
  size: number
  url: string
}

export interface PortraitStressOptions {
  aiNotice: boolean
  captionLong: boolean
  /** 0..100 */
  chromeOpacity: number
  friendLikes: boolean
  safeOverlay: boolean
}

export interface PortraitDevicePreset {
  aspectHeight: number
  aspectWidth: number
  cropPerSidePct: number
  hasDynamicIsland: boolean
  id: PortraitDeviceId
  label: string
  ratioLabel: string
}

export interface PortraitRect {
  height: number
  width: number
  x: number
  y: number
}

export type PortraitPointZoneId
  = | 'upper'
    | 'lower-mid'
    | 'lower-safe'
    | 'top-chrome'
    | 'right-rail'
    | 'left-friend-rail'
    | 'bottom-caption'
    | 'side-crop-margin'

export interface PortraitPointVerdict {
  label: string
  severity: 'safe' | 'caution' | 'danger'
  x: number
  y: number
  zoneId: PortraitPointZoneId
}

export interface PortraitPlatformMeta {
  description: string
  id: PortraitPlatformMode
  label: string
  platform: 'douyin' | 'xiaohongshu'
  shortLabel: string
}

export const PORTRAIT_CANVAS = { width: 1080, height: 1920 } as const

export const PORTRAIT_DEVICE_PRESETS: readonly PortraitDevicePreset[] = [
  {
    aspectHeight: 19.5,
    aspectWidth: 9,
    cropPerSidePct: 4.3,
    hasDynamicIsland: true,
    id: 'iphone-195-9',
    label: 'iPhone 15/16 Pro',
    ratioLabel: '19.5:9',
  },
  {
    aspectHeight: 20,
    aspectWidth: 9,
    cropPerSidePct: 5.6,
    hasDynamicIsland: false,
    id: 'android-20-9',
    label: 'Android 全面屏',
    ratioLabel: '20:9',
  },
  {
    aspectHeight: 16,
    aspectWidth: 9,
    cropPerSidePct: 0,
    hasDynamicIsland: false,
    id: 'standard-9-16',
    label: '标准 9:16 母版',
    ratioLabel: '9:16',
  },
] as const

export const PORTRAIT_PLATFORM_META: Record<PortraitPlatformMode, PortraitPlatformMeta> = {
  'douyin-viewer': {
    description: '抖音观众视角：顶部频道栏、右侧头像/点赞/评论/收藏列、底部作者与文案。',
    id: 'douyin-viewer',
    label: '抖音 · 观众态',
    platform: 'douyin',
    shortLabel: '抖音观众',
  },
  'douyin-owner': {
    description: '抖音作者/反馈态：在观众态基础上，左下额外出现好友点赞头像与弹幕按钮（x 0..220）。',
    id: 'douyin-owner',
    label: '抖音 · 作者态',
    platform: 'douyin',
    shortLabel: '抖音作者',
  },
  'xhs-video': {
    description: '小红书视频页：顶部返回/关注栏、右侧互动列、底部标题与话题文案。',
    id: 'xhs-video',
    label: '小红书 · 视频页',
    platform: 'xiaohongshu',
    shortLabel: '小红书视频',
  },
  'xhs-feed': {
    description: '小红书双列信息流：封面按 3:4 居中裁切（y 240..1680），检查主视觉是否保留。',
    id: 'xhs-feed',
    label: '小红书 · 信息流封面',
    platform: 'xiaohongshu',
    shortLabel: '小红书封面',
  },
}

export const PORTRAIT_SAFE_ZONES = {
  /** y 240..820, x 96..984 — symmetric main visual area. */
  upper: { x: 96, y: 240, width: 888, height: 580 },
  /** y 820..1185, x 190..890 — narrowed to avoid the right action rail. */
  lowerMid: { x: 190, y: 820, width: 700, height: 365 },
  /** y 1185..1330, x 220..860 — avoids left friend rail and right action rail. */
  lowerSafe: { x: 220, y: 1185, width: 640, height: 145 },
  /** Foreground cards, captions and characters must never extend below this line. */
  captionCeilingY: 1330,
  leftFriendRail: { x: 0, y: 1185, width: 220, height: 675 },
  rightActionRail: { x: 890, y: 880, width: 190, height: 1000 },
  topChrome: { x: 0, y: 0, width: 1080, height: 240 },
  xhsFeed3x4Crop: { x: 0, y: 240, width: 1080, height: 1440 },
} as const satisfies Record<string, PortraitRect | number>

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value))
    return min
  return Math.min(max, Math.max(min, value))
}

function containsPoint(rect: PortraitRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
}

/**
 * Classify a point of the 1080×1920 canvas against the preview safe zones.
 * Coordinates are clamped to the canvas first; non-finite values clamp to 0.
 */
export function classifyPortraitPoint(x: number, y: number): PortraitPointVerdict {
  const px = clampNumber(x, 0, PORTRAIT_CANVAS.width)
  const py = clampNumber(y, 0, PORTRAIT_CANVAS.height)
  const verdict = (zoneId: PortraitPointZoneId, severity: PortraitPointVerdict['severity'], label: string): PortraitPointVerdict =>
    ({ label, severity, x: px, y: py, zoneId })
  const zones = PORTRAIT_SAFE_ZONES

  if (py < zones.topChrome.y + zones.topChrome.height)
    return verdict('top-chrome', 'danger', '顶部状态栏 / 频道栏遮挡')
  if (py >= zones.captionCeilingY)
    return verdict('bottom-caption', 'danger', '底部文案 / 字幕硬上限以下')
  if (px >= zones.rightActionRail.x && py >= zones.rightActionRail.y)
    return verdict('right-rail', 'danger', '右侧头像 / 点赞 / 评论列遮挡')
  if (px <= zones.leftFriendRail.x + zones.leftFriendRail.width && py >= zones.leftFriendRail.y)
    return verdict('left-friend-rail', 'caution', '左下好友点赞头像 / 弹幕按钮（作者态）')
  if (containsPoint(zones.upper, px, py))
    return verdict('upper', 'safe', '上半屏主视觉安全区')
  if (containsPoint(zones.lowerMid, px, py))
    return verdict('lower-mid', 'safe', '中下交互避让区')
  if (containsPoint(zones.lowerSafe, px, py))
    return verdict('lower-safe', 'safe', '最下双边全避让区')
  return verdict('side-crop-margin', 'caution', '侧边裁切余量（全面屏可能被裁）')
}
