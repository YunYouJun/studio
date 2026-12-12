import type { PortraitMediaItem, PortraitMediaKind } from '../../shared/portrait-preview'
import { readdir, realpath, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export const PORTRAIT_PREVIEW_STREAM_ENDPOINT = '/api/portrait-preview/stream'

const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov'])
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp'])
const RENDER_EXTENSIONS = new Set(['.mp4', '.webm', '.mov'])
const QA_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.mp4', '.webm'])
const MAX_SCAN_DEPTH = 8

const MIME_TYPES: Record<string, string> = {
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
}

export type PortraitPreviewMediaErrorCode = 'forbidden' | 'not-found'

/** Error carrying the HTTP intent (403 forbidden / 404 not found) for route mapping. */
export class PortraitPreviewMediaError extends Error {
  readonly code: PortraitPreviewMediaErrorCode

  constructor(code: PortraitPreviewMediaErrorCode, message: string) {
    super(message)
    this.name = 'PortraitPreviewMediaError'
    this.code = code
  }
}

export class PortraitByteRangeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PortraitByteRangeError'
  }
}

export function getPortraitMediaKind(filePath: string): PortraitMediaKind | undefined {
  const ext = extname(filePath).toLowerCase()
  if (VIDEO_EXTENSIONS.has(ext))
    return 'video'
  if (IMAGE_EXTENSIONS.has(ext))
    return 'image'
  return undefined
}

export function getPortraitMediaMimeType(filePath: string): string {
  return MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream'
}

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target)
  return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

function toPosix(path: string): string {
  return path.split(sep).join('/')
}

type PortraitScanCategory = 'render' | 'qa'

/** Whether a POSIX repo-relative path is in an allowlisted preview location. */
function getAllowedCategory(rel: string): PortraitScanCategory | undefined {
  const ext = extname(rel).toLowerCase()
  if (rel.startsWith('.studio/videos/') && rel.includes('/renders/') && RENDER_EXTENSIONS.has(ext))
    return 'render'
  if (rel.startsWith('.studio/publish/') && rel.includes('/qa/') && QA_EXTENSIONS.has(ext))
    return 'qa'
  return undefined
}

async function collectFiles(dir: string, depth: number, out: string[]): Promise<void> {
  if (depth > MAX_SCAN_DEPTH)
    return
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  }
  catch {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules')
      continue
    const full = join(dir, entry.name)
    // Symlinks are skipped during discovery; resolution re-verifies real paths anyway.
    if (entry.isDirectory())
      await collectFiles(full, depth + 1, out)
    else if (entry.isFile())
      out.push(full)
  }
}

function buildLabel(rel: string): string {
  // `.studio/videos/<project>/renders/<file>` → `<project> · <file>`
  const parts = rel.split('/')
  const project = parts[2] ?? ''
  return project ? `${project} · ${basename(rel)}` : basename(rel)
}

/**
 * Discover local portrait renders (`.studio/videos/**\/renders/*`) and publish QA
 * artifacts (`.studio/publish/**\/qa/*`), videos first, then newest first.
 */
export async function discoverPortraitPreviewMedia(repoRoot: string): Promise<PortraitMediaItem[]> {
  if (!repoRoot)
    return []
  const root = resolve(repoRoot)
  const files: string[] = []
  await collectFiles(join(root, '.studio/videos'), 0, files)
  await collectFiles(join(root, '.studio/publish'), 0, files)

  const items: PortraitMediaItem[] = []
  for (const file of files) {
    const rel = toPosix(relative(root, file))
    const category = getAllowedCategory(rel)
    const kind = getPortraitMediaKind(file)
    if (!category || !kind)
      continue
    // Only direct children of a `renders/` or `qa/` directory are listed.
    const parent = rel.split('/').at(-2)
    if (parent !== (category === 'render' ? 'renders' : 'qa'))
      continue
    let info
    try {
      info = await stat(file)
    }
    catch {
      continue
    }
    items.push({
      category,
      kind,
      label: buildLabel(rel),
      mtimeMs: info.mtimeMs,
      name: rel,
      size: info.size,
      url: `${PORTRAIT_PREVIEW_STREAM_ENDPOINT}?path=${encodeURIComponent(rel)}`,
    })
  }

  return items.sort((a, b) => {
    if (a.kind !== b.kind)
      return a.kind === 'video' ? -1 : 1
    return b.mtimeMs - a.mtimeMs
  })
}

/**
 * Resolve a repo-relative media path to an absolute real path, enforcing the
 * preview allowlist and real-path containment inside `repoRoot`.
 */
export async function resolvePortraitPreviewMediaPath(repoRoot: string, requestedRel: string): Promise<string> {
  if (!repoRoot)
    throw new PortraitPreviewMediaError('not-found', 'Studio repository root is not configured')
  if (typeof requestedRel !== 'string' || !requestedRel.trim())
    throw new PortraitPreviewMediaError('forbidden', 'Media path is required')
  if (requestedRel.includes('\0'))
    throw new PortraitPreviewMediaError('forbidden', 'Media path contains a null byte')
  const normalized = requestedRel.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized))
    throw new PortraitPreviewMediaError('forbidden', 'Media path must be repository-relative')
  const segments = normalized.split('/')
  if (segments.some(segment => segment === '..' || segment === '.' || segment === ''))
    throw new PortraitPreviewMediaError('forbidden', 'Media path must not contain traversal segments')
  if (!getAllowedCategory(normalized))
    throw new PortraitPreviewMediaError('forbidden', 'Media path is outside the portrait preview allowlist')

  let rootReal: string
  let fileReal: string
  try {
    rootReal = await realpath(resolve(repoRoot))
    fileReal = await realpath(join(rootReal, ...segments))
  }
  catch {
    throw new PortraitPreviewMediaError('not-found', 'Media file does not exist')
  }
  if (!isInside(rootReal, fileReal))
    throw new PortraitPreviewMediaError('forbidden', 'Media path resolves outside the repository')
  // Symlinks inside the tree must still land in an allowlisted location.
  if (!getAllowedCategory(toPosix(relative(rootReal, fileReal))))
    throw new PortraitPreviewMediaError('forbidden', 'Media path resolves outside the portrait preview allowlist')

  const info = await stat(fileReal).catch(() => undefined)
  if (!info?.isFile())
    throw new PortraitPreviewMediaError('not-found', 'Media file does not exist')
  return fileReal
}

/**
 * Parse a single HTTP `Range: bytes=…` header. Returns `undefined` when no
 * header is present and throws `PortraitByteRangeError` for invalid or
 * unsatisfiable ranges (callers answer 416).
 */
export function parseByteRange(header: string | undefined, totalSize: number): { start: number, end: number } | undefined {
  if (header === undefined || header === '')
    return undefined
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/)
  if (!match || (!match[1] && !match[2]))
    throw new PortraitByteRangeError('Invalid byte range')
  if (!Number.isSafeInteger(totalSize) || totalSize <= 0)
    throw new PortraitByteRangeError('Unsatisfiable byte range')
  let start: number
  let end: number
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0)
      throw new PortraitByteRangeError('Unsatisfiable byte range')
    start = Math.max(0, totalSize - suffix)
    end = totalSize - 1
  }
  else {
    start = Number(match[1])
    end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= totalSize)
    throw new PortraitByteRangeError('Unsatisfiable byte range')
  return { start, end }
}
