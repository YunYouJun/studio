import type {
  StillnessCompositionSummary,
  StillnessCutItem,
  StillnessReportSummary,
  StillnessRunItem,
  StillnessRunRequest,
  StillnessStatus,
} from '../../shared/local-tools'
import { execFile } from 'node:child_process'
import { access, mkdtemp, readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { ensureToolDirectory, isToolChild } from './local-tool-files'
import {
  getPortraitMediaKind,
  PortraitPreviewMediaError,
  resolvePortraitPreviewMediaPath,
} from './portrait-preview-media'

const execFileAsync = promisify(execFile)

export const STILLNESS_ARTIFACT_ENDPOINT = '/api/tools/stillness/artifact'

const ARTIFACT_NAMES = new Set(['stillness.svg', 'stillness.png'])
const MAX_REPORT_COUNT = 30
const MAX_SCAN_DEPTH = 6
const STILLNESS_TIMEOUT_MS = 180_000

export class LocalStillnessError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.name = 'LocalStillnessError'
    this.statusCode = statusCode
  }
}

function toPosix(filePath: string): string {
  return filePath.split(sep).join('/')
}

function isAllowedStillnessRelDir(relDir: string): boolean {
  if (relDir.startsWith('.studio/qa/stillness/'))
    return true
  if (relDir.startsWith('.studio/videos/') && relDir.includes('/snapshots/'))
    return true
  return false
}

function isAllowedArtifactRelPath(relPath: string): boolean {
  if (!ARTIFACT_NAMES.has(basename(relPath)))
    return false
  return isAllowedStillnessRelDir(toPosix(dirname(relPath)))
}

export function validateStillnessReadingSpec(value?: string): string {
  const trimmed = (value ?? '').trim()
  if (!trimmed)
    return ''
  const parts = trimmed.split(',').map(part => part.trim())
  const normalized: string[] = []
  for (const part of parts) {
    const match = part.match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/)
    if (!match)
      throw new LocalStillnessError(400, `读字窗口格式应为 起秒:止秒（如 12.0:16.5），收到：${part}`)
    const start = Number(match[1])
    const end = Number(match[2])
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      throw new LocalStillnessError(400, `读字窗口止秒必须大于起秒，收到：${part}`)
    normalized.push(`${start}:${end}`)
  }
  return normalized.join(',')
}

export function validateStillnessCutSpec(value?: string): string {
  const trimmed = (value ?? '').trim()
  if (!trimmed)
    return ''
  const parts = trimmed.split(',').map(part => part.trim())
  const normalized: string[] = []
  for (const part of parts) {
    if (!/^\d+(?:\.\d+)?$/.test(part))
      throw new LocalStillnessError(400, `章节切点格式应为逗号分隔秒数（如 24.5,58.0），收到：${part}`)
    const sec = Number(part)
    if (!Number.isFinite(sec) || sec < 0)
      throw new LocalStillnessError(400, `章节切点必须为非负秒数，收到：${part}`)
    normalized.push(String(sec))
  }
  return normalized.join(',')
}

function parseRuns(raw: unknown): StillnessRunItem[] {
  if (!Array.isArray(raw))
    return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(item => ({
      duration: Number(item.duration) || 0,
      end: Number(item.end) || 0,
      start: Number(item.start) || 0,
    }))
}

function parseComposition(raw: unknown): StillnessCompositionSummary | null {
  if (!raw || typeof raw !== 'object')
    return null
  const record = raw as Record<string, unknown>
  return {
    holdShare: Number(record.holdShare) || 0,
    holds: parseRuns(record.holds),
    longestHoldSec: Number(record.longestHoldSec) || 0,
  }
}

function parseCuts(raw: unknown): StillnessCutItem[] {
  if (!Array.isArray(raw))
    return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(item => ({
      keptPct: Number(item.keptPct) || 0,
      registered: Boolean(item.registered),
      t: Number(item.t) || 0,
    }))
}

function buildVideoRelAndLabel(rawVideo: string, repoRoot: string): { label: string, relPath: string } {
  const trimmed = rawVideo.trim()
  if (!trimmed)
    return { label: '未知视频', relPath: '' }
  const root = resolve(repoRoot)
  const candidate = isAbsolute(trimmed) ? trimmed : resolve(root, trimmed)
  if (isToolChild(root, candidate)) {
    const rel = toPosix(relative(root, candidate))
    const parts = rel.split('/')
    const project = parts[0] === '.studio' && parts[1] === 'videos' ? parts[2] : ''
    return {
      label: project ? `${project} · ${basename(rel)}` : basename(rel),
      relPath: rel,
    }
  }
  return { label: basename(trimmed), relPath: '' }
}

export function parseStillnessReportJson(
  raw: unknown,
  meta: {
    createdAtMs: number
    hasPng: boolean
    hasSvg: boolean
    id: string
    relDir: string
    repoRoot: string
    aliasRoot?: string
  },
): StillnessReportSummary | null {
  if (!raw || typeof raw !== 'object')
    return null
  const record = raw as Record<string, unknown>
  const measured = (record.measured && typeof record.measured === 'object')
    ? record.measured as Record<string, unknown>
    : null
  if (!measured || !['通过', '未通过'].includes(String(record.status)) || !Number.isFinite(measured.ratio) || !Number.isFinite(measured.longestSec))
    return null

  const status: StillnessStatus = record.status === '通过' ? '通过' : '未通过'
  const video = typeof record.video === 'string' ? record.video : ''
  const videoRoot = meta.aliasRoot && isAbsolute(video) && isToolChild(meta.aliasRoot, video) ? meta.aliasRoot : meta.repoRoot
  const videoInfo = buildVideoRelAndLabel(video, videoRoot)
  const svgRel = `${meta.relDir}/stillness.svg`
  const pngRel = `${meta.relDir}/stillness.png`

  return {
    composition: parseComposition(measured.composition),
    createdAtMs: meta.createdAtMs,
    cuts: parseCuts(measured.cuts),
    duration: Number(record.duration) || 0,
    id: meta.id,
    longestSec: Number(measured.longestSec) || 0,
    pngUrl: meta.hasPng ? `${STILLNESS_ARTIFACT_ENDPOINT}?path=${encodeURIComponent(pngRel)}` : undefined,
    ratio: Number(measured.ratio) || 0,
    reasons: Array.isArray(record.reasons) ? record.reasons.map(String) : [],
    relDir: meta.relDir,
    review: Array.isArray(record.review) ? record.review.map(String) : [],
    status,
    stillRuns: parseRuns(measured.stillRuns),
    svgUrl: meta.hasSvg ? `${STILLNESS_ARTIFACT_ENDPOINT}?path=${encodeURIComponent(svgRel)}` : undefined,
    videoLabel: videoInfo.label,
    videoRelPath: videoInfo.relPath,
  }
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  }
  catch {
    return false
  }
}

async function collectReportFiles(dir: string, depth: number, out: string[]): Promise<void> {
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
    if (entry.isDirectory())
      await collectReportFiles(full, depth + 1, out)
    else if (entry.isFile() && entry.name === 'stillness.json')
      out.push(full)
  }
}

export async function listStillnessReports(repoRoot: string): Promise<StillnessReportSummary[]> {
  if (!repoRoot)
    return []
  const root = await realpath(repoRoot)
  const found: string[] = []
  await collectReportFiles(join(root, '.studio/qa/stillness'), 0, found)
  await collectReportFiles(join(root, '.studio/videos'), 0, found)

  const reports: StillnessReportSummary[] = []
  for (const reportFile of found) {
    const dirAbs = dirname(reportFile)
    const relDir = toPosix(relative(root, dirAbs))
    if (!isAllowedStillnessRelDir(relDir))
      continue
    try {
      if (await realpath(reportFile) !== reportFile)
        continue
      const [info, rawText, hasSvg, hasPng] = await Promise.all([
        stat(reportFile),
        readFile(reportFile, 'utf8'),
        fileExists(join(dirAbs, 'stillness.svg')),
        fileExists(join(dirAbs, 'stillness.png')),
      ])
      const parsed = parseStillnessReportJson(JSON.parse(rawText), {
        aliasRoot: resolve(repoRoot),
        createdAtMs: info.mtimeMs,
        hasPng,
        hasSvg,
        id: relDir,
        relDir,
        repoRoot: root,
      })
      if (parsed)
        reports.push(parsed)
    }
    catch {
      continue
    }
  }

  return reports
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, MAX_REPORT_COUNT)
}

export async function resolveStillnessArtifactPath(repoRoot: string, requestedRel: string): Promise<string> {
  if (!repoRoot)
    throw new LocalStillnessError(404, 'Studio repository root is not configured')
  if (typeof requestedRel !== 'string' || !requestedRel.trim())
    throw new LocalStillnessError(403, 'Artifact path is required')
  if (requestedRel.includes('\0'))
    throw new LocalStillnessError(403, 'Artifact path is invalid')

  const normalized = requestedRel.replace(/\\/g, '/')
  if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized))
    throw new LocalStillnessError(403, 'Artifact path must be repository-relative')
  const segments = normalized.split('/')
  if (segments.some(segment => segment === '..' || segment === '.' || segment === ''))
    throw new LocalStillnessError(403, 'Artifact path must not contain traversal segments')
  if (!isAllowedArtifactRelPath(normalized))
    throw new LocalStillnessError(403, 'Artifact path is outside the stillness allowlist')

  let rootReal: string
  let fileReal: string
  try {
    rootReal = await realpath(resolve(repoRoot))
    fileReal = await realpath(join(rootReal, ...segments))
  }
  catch {
    throw new LocalStillnessError(404, 'Stillness artifact not found')
  }
  if (!isToolChild(rootReal, fileReal) || !isAllowedArtifactRelPath(toPosix(relative(rootReal, fileReal))))
    throw new LocalStillnessError(403, 'Artifact path resolves outside the stillness allowlist')

  const info = await stat(fileReal).catch(() => undefined)
  if (!info?.isFile())
    throw new LocalStillnessError(404, 'Stillness artifact not found')
  return fileReal
}

function makeSlug(filePath: string): string {
  const stem = basename(filePath, extname(filePath))
  const safe = stem.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return safe || 'video'
}

export async function runLocalStillness(
  repoRoot: string,
  request: StillnessRunRequest,
): Promise<StillnessReportSummary> {
  if (!repoRoot)
    throw new LocalStillnessError(500, 'Studio repository root is not configured')

  let videoAbs: string
  try {
    videoAbs = await resolvePortraitPreviewMediaPath(repoRoot, request.videoPath)
  }
  catch (error) {
    if (error instanceof PortraitPreviewMediaError)
      throw new LocalStillnessError(error.code === 'not-found' ? 404 : 403, error.message)
    throw new LocalStillnessError(400, '无效的视频路径')
  }

  if (getPortraitMediaKind(videoAbs) !== 'video')
    throw new LocalStillnessError(400, '运动体检仅支持 MP4 / WebM / MOV 视频文件')

  const reading = validateStillnessReadingSpec(request.reading)
  const cut = validateStillnessCutSpec(request.cut)

  const root = await realpath(repoRoot)
  const scriptPath = join(root, 'scripts/video/stillness.mjs')
  if (!await fileExists(scriptPath))
    throw new LocalStillnessError(500, '未找到 scripts/video/stillness.mjs')

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const parent = await ensureToolDirectory(root, '.studio', 'qa', 'stillness')
  const outAbs = await mkdtemp(join(parent, `${makeSlug(videoAbs)}-${stamp}-`))
  const relDir = toPosix(relative(root, outAbs))

  const args = [scriptPath, '--video', videoAbs, '--out', outAbs]
  if (reading)
    args.push('--reading', reading)
  if (cut)
    args.push('--cut', cut)

  try {
    await execFileAsync(process.execPath, args, {
      cwd: root,
      maxBuffer: 16 * 1024 * 1024,
      timeout: STILLNESS_TIMEOUT_MS,
    })
  }
  catch (error) {
    const execError = error as Error & { code?: number | string, stderr?: string }
    // stillness.mjs exits 2 when the hard-gate status is '未通过' (report files are still written).
    if (execError.code !== 2) {
      await rm(outAbs, { recursive: true, force: true })
      const detail = String(execError.stderr || execError.message || '运动体检执行失败').trim()
      throw new LocalStillnessError(500, detail)
    }
  }

  const reportFile = join(outAbs, 'stillness.json')
  if (!await fileExists(reportFile))
    throw new LocalStillnessError(500, '运动体检未生成 stillness.json 报告')

  const [info, rawText, hasSvg, hasPng] = await Promise.all([
    stat(reportFile),
    readFile(reportFile, 'utf8'),
    fileExists(join(outAbs, 'stillness.svg')),
    fileExists(join(outAbs, 'stillness.png')),
  ])
  const parsed = parseStillnessReportJson(JSON.parse(rawText), {
    createdAtMs: info.mtimeMs,
    hasPng,
    hasSvg,
    id: relDir,
    relDir,
    repoRoot: root,
  })
  if (!parsed)
    throw new LocalStillnessError(500, 'stillness.json 格式无法解析')
  return parsed
}
