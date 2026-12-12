import type {
  VoiceoverBackend,
  VoiceoverClipSpecItem,
  VoiceoverManifestClipSummary,
  VoiceoverProjectDetail,
  VoiceoverProjectsResponse,
  VoiceoverProjectSummary,
  VoiceoverRunRequest,
  VoiceoverRunResult,
} from '../../shared/voiceover-workbench'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import { ensureToolDirectory, isToolChild } from './local-tool-files'

const execFileAsync = promisify(execFile)
const BACKENDS = ['breeze-mlx', 'mock'] as const
const MAX_SPEC_BYTES = 2 * 1024 * 1024
const MAX_MANIFEST_BYTES = 32 * 1024 * 1024
const CANDIDATE = /^(.+)\.seg(\d+)\.s(-?\d+)(\.cushion)?\.wav$/
const activeBuilds = new Set<string>()
const clipId = z.string().regex(/^[\p{L}\p{N}_][\p{L}\p{N}_.-]{0,119}$/u)
const specSchema = z.looseObject({
  version: z.number(),
  voiceAnchor: z.string().optional(),
  output: z.object({ manifest: z.string().optional(), srt: z.string().optional() }).optional(),
  ttsParams: z.looseObject({ baseSeed: z.number().optional() }).optional(),
  clips: z.array(z.looseObject({ id: clipId })).min(1),
})
const manifestSchema = z.object({
  backend: z.enum(BACKENDS),
  avgCharsPerSec: z.number().optional(),
  generatedAt: z.string().optional(),
  totalVoiceDuration: z.number().optional(),
  clips: z.array(z.looseObject({
    id: clipId,
    path: z.string().endsWith('.wav'),
    duration: z.number(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    charPerSec: z.number().optional(),
    captionCues: z.array(z.unknown()).optional(),
    lipFrames: z.array(z.unknown()).optional(),
    segmentTails: z.array(z.looseObject({ index: z.number(), seed: z.number(), cushionApplied: z.boolean().optional() })).optional(),
  })).min(1),
})
type Spec = z.infer<typeof specSchema>
type Manifest = z.infer<typeof manifestSchema>
type Clip = Manifest['clips'][number]

export class LocalVoiceoverError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message)
    this.name = 'LocalVoiceoverError'
  }
}

export function voiceoverBackend(value: unknown): VoiceoverBackend | undefined {
  if (value === undefined || value === 'mock' || value === 'breeze-mlx')
    return value
  throw new LocalVoiceoverError(400, '请选择 Breeze-MLX 或 Mock')
}

function toPosix(path: string) {
  return path.split(sep).join('/')
}

async function fileExists(path: string) {
  return (await stat(path).catch(() => null))?.isFile() ?? false
}

function forbidden(): never {
  throw new LocalVoiceoverError(403, '仅支持当前配音工程内的脚本与产物')
}

async function projectFile(base: string, target: string) {
  const path = resolve(base, target)
  if (!isToolChild(base, path) || path.includes('\0'))
    forbidden()
  const actual = await realpath(path).catch(() => null)
  if (actual && actual !== path)
    forbidden()
  return path
}

async function readJson(path: string, limit: number): Promise<unknown> {
  const info = await stat(path)
  if (!info.isFile() || info.size > limit)
    throw new LocalVoiceoverError(400, '配音 JSON 文件类型或大小异常')
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  }
  catch {
    throw new LocalVoiceoverError(400, '无法解析配音 JSON，请检查文件内容')
  }
}

export async function resolveVoiceoverSpecPath(repoRoot: string, requestedRel: string) {
  const relPath = requestedRel?.replace(/\\/g, '/')
  if (!repoRoot || !/^\.studio\/(?:voiceover|videos)\/.+\/[^/]+\.json$/i.test(relPath)
    || relPath.split('/').slice(1).some(part => !part || part.startsWith('.') || part === 'build' || part === 'node_modules')) {
    forbidden()
  }
  const root = await realpath(repoRoot)
  const absPath = await projectFile(root, relPath)
  if (!await fileExists(absPath))
    throw new LocalVoiceoverError(404, '未找到配音脚本')
  return { absPath, relPath, root }
}

function label(rel: string) {
  return `${rel.split('/')[2]} · ${basename(rel)}`
}

function parseClipSpec(raw: Spec['clips'][number], baseSeed = 45): VoiceoverClipSpecItem {
  const segments = Array.isArray(raw.segments)
    ? raw.segments.map(seg => typeof seg === 'string' ? seg : String(seg?.ttsText ?? seg?.text ?? '')).filter(Boolean)
    : []
  return {
    id: raw.id,
    captionPairs: Array.isArray(raw.captionPairs) ? raw.captionPairs.filter(Array.isArray).map(pair => [String(pair[0]), String(pair[1])]) : [],
    instruct: typeof raw.instruct === 'string' ? raw.instruct : undefined,
    preset: typeof raw.preset === 'string' ? raw.preset : undefined,
    scene: typeof raw.scene === 'string' ? raw.scene : undefined,
    seeds: (Array.isArray(raw.seeds) && raw.seeds.length ? raw.seeds : [raw.seed ?? baseSeed]).map(Number).filter(Number.isFinite),
    segments,
    ttsText: String(raw.ttsText || raw.alignText || segments.join('——')).trim(),
  }
}

async function readSpec(path: string) {
  const raw = await readJson(path, MAX_SPEC_BYTES)
  const parsed = specSchema.safeParse(raw)
  if (!parsed.success || !raw || typeof raw !== 'object' || 'generatedAt' in raw
    || parsed.data.clips.some(c => 'path' in c || !('ttsText' in c || 'alignText' in c || 'segments' in c))) {
    throw new LocalVoiceoverError(400, '请使用包含 version、合法片段 ID 和台词的配音脚本')
  }
  return parsed.data
}

async function collectSpecs(dir: string, depth: number, out: string[]) {
  if (depth > 5 || await realpath(dir).catch(() => null) !== dir)
    return
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith('.') || ['node_modules', 'build', 'dist', 'renders', 'snapshots'].includes(entry.name))
      continue
    const full = join(dir, entry.name)
    if (entry.isDirectory())
      await collectSpecs(full, depth + 1, out)
    else if (depth && entry.isFile() && extname(entry.name) === '.json')
      out.push(full)
  }
}

// CLI artifacts are read-only inputs. Web builds use --out-dir, isolated by script and backend.
function buildFolder(spec: string) {
  return `studio-${createHash('sha256').update(basename(spec)).digest('hex').slice(0, 16)}`
}

async function findOutput(path: string, spec: Spec, backend?: VoiceoverBackend) {
  const base = dirname(path)
  // Prefer an existing real recording over a web mock, even when it came from the CLI.
  const managed = (engine: VoiceoverBackend) => {
    const dir = join(base, 'build', buildFolder(path), engine)
    return { manifest: join(dir, 'voice-manifest.json'), srt: join(dir, 'voiceover.srt'), managed: true, engine }
  }
  const cli = {
    manifest: resolve(base, spec.output?.manifest || 'build/voice-manifest.json'),
    srt: resolve(base, spec.output?.srt || 'build/voiceover.srt'),
    managed: false,
    engine: undefined,
  }
  const candidates = backend ? [managed(backend), cli] : [managed('breeze-mlx'), cli, managed('mock')]
  let fallback
  for (const candidate of candidates) {
    if (extname(candidate.manifest) !== '.json' || extname(candidate.srt) !== '.srt')
      continue
    const manifest = await projectFile(base, candidate.manifest)
    if (!await fileExists(manifest))
      continue
    const data = manifestSchema.safeParse(await readJson(manifest, MAX_MANIFEST_BYTES))
    if (!data.success || (backend && data.data.backend !== backend) || (candidate.engine && data.data.backend !== candidate.engine))
      continue
    const srt = await projectFile(base, candidate.srt)
    const output = { ...candidate, srt, data: data.data, dir: dirname(manifest) }
    if (backend || candidate.managed || data.data.backend === 'breeze-mlx')
      return output
    fallback = output
  }
  return fallback
}
type Output = NonNullable<Awaited<ReturnType<typeof findOutput>>>

export async function discoverVoiceoverProjects(repoRoot: string): Promise<VoiceoverProjectsResponse> {
  if (!repoRoot)
    return { projects: [], runnerAvailable: false }
  const root = await realpath(repoRoot)
  const candidates: string[] = []
  await collectSpecs(join(root, '.studio/voiceover'), 0, candidates)
  await collectSpecs(join(root, '.studio/videos'), 0, candidates)
  const projects: VoiceoverProjectSummary[] = []
  for (const file of candidates) {
    try {
      const spec = await readSpec(file)
      const rel = toPosix(relative(root, file))
      const output = await findOutput(file, spec)
      projects.push({
        clipCount: spec.clips.length,
        hasManifest: Boolean(output),
        label: label(rel),
        mtimeMs: (await stat(file)).mtimeMs,
        projectDir: toPosix(dirname(rel)),
        specPath: rel,
      })
    }
    catch {
      // Other JSON in video projects is not a voiceover script.
    }
  }
  return {
    projects: projects.sort((a, b) => b.mtimeMs - a.mtimeMs),
    runnerAvailable: await fileExists(join(root, 'tools/voiceover/run.py')),
  }
}

async function wavPath(base: string, output: Output, clip: Clip) {
  const path = await projectFile(base, resolve(output.dir, clip.path))
  return await fileExists(path) ? path : projectFile(base, clip.path)
}

async function candidateFiles(output: Output) {
  if (!output.managed)
    return []
  const raw = await projectFile(output.dir, 'raw')
  return (await readdir(raw, { withFileTypes: true }).catch(() => []))
    .filter(entry => entry.isFile() && CANDIDATE.test(entry.name))
    .map(entry => entry.name)
    .sort()
}

async function openProject(repoRoot: string, rel: string, backend?: VoiceoverBackend) {
  const paths = await resolveVoiceoverSpecPath(repoRoot, rel)
  const spec = await readSpec(paths.absPath)
  const output = await findOutput(paths.absPath, spec, voiceoverBackend(backend))
  return { ...paths, spec, output, base: dirname(paths.absPath) }
}

export async function loadVoiceoverProjectDetail(
  repoRoot: string,
  requestedRel: string,
  backend?: VoiceoverBackend,
): Promise<VoiceoverProjectDetail> {
  const { root, relPath, base, absPath, spec, output } = await openProject(repoRoot, requestedRel, backend)
  const data = output?.data
  const params = new URLSearchParams({ spec: relPath, backend: data?.backend ?? backend ?? 'breeze-mlx' })
  const files = output ? await candidateFiles(output) : []
  const byId = new Map(data?.clips.map(clip => [clip.id, clip]))
  let stale = !!output && (await stat(absPath)).mtimeMs > (await stat(output.manifest)).mtimeMs
  const clips = await Promise.all(spec.clips.map(async (raw) => {
    const item = parseClipSpec(raw, spec.ttsParams?.baseSeed)
    const clip = byId.get(item.id)
    if (!clip || !output)
      return { spec: item, manifest: null }
    const audio = await wavPath(base, output, clip)
    const url = `/api/tools/voiceover/audio?${params}&clip=${encodeURIComponent(item.id)}`
    const manifest: VoiceoverManifestClipSummary = {
      id: item.id,
      audioUrl: await fileExists(audio) ? url : undefined,
      candidates: files.flatMap((name) => {
        const match = CANDIDATE.exec(name)
        if (!match || match[1] !== item.id)
          return []
        const segment = Number(match[2])
        const seed = Number(match[3])
        const cushion = Boolean(match[4])
        const chosen = !!clip.segmentTails?.some(t => t.index === segment && t.seed === seed && !!t.cushionApplied === cushion)
        return [{ audioUrl: `${url}&candidate=${encodeURIComponent(name)}`, chosen, seed, segment, cushion }]
      }),
      hasSegmentTails: clip.segmentTails?.length === (item.segments.length || 1)
        && clip.segmentTails.every((seg, index) => seg.index === index && Number.isFinite(seg.rawTailRms)),
      charPerSec: clip.charPerSec,
      cueCount: clip.captionCues?.length ?? 0,
      duration: clip.duration,
      lipFrameCount: Array.isArray(clip.lipFrames) ? clip.lipFrames.length : 0,
      sha256: clip.sha256,
      wavPath: clip.path,
    }
    if (clip.ttsText && clip.ttsText !== item.ttsText)
      stale = true
    return { spec: item, manifest }
  }))
  return {
    avgCharsPerSec: data?.avgCharsPerSec,
    backend: data?.backend,
    clips,
    generatedAt: data?.generatedAt,
    hasManifest: Boolean(data),
    label: label(relPath),
    manifestPath: output ? toPosix(relative(root, output.manifest)) : undefined,
    manifestUrl: output ? `/api/tools/voiceover/export?${params}&format=manifest` : undefined,
    srtUrl: output && await fileExists(output.srt) ? `/api/tools/voiceover/export?${params}&format=srt` : undefined,
    stale: stale || (!!data && (data.clips.length !== clips.length || clips.some(row => !row.manifest))),
    specPath: relPath,
    totalVoiceDuration: data?.totalVoiceDuration,
    version: spec.version,
    voiceAnchor: spec.voiceAnchor,
  }
}

export async function resolveVoiceoverClipAudioPath(
  repoRoot: string,
  specRel: string,
  id: string,
  backend?: VoiceoverBackend,
  candidate?: string,
) {
  if (!clipId.safeParse(id).success)
    forbidden()
  const { spec, base, output } = await openProject(repoRoot, specRel, backend)
  const clip = output?.data.clips.find(item => item.id === id)
  if (!output || !clip || !spec.clips.some(item => item.id === id))
    forbidden()
  if (candidate) {
    if (CANDIDATE.exec(candidate)?.[1] !== id || !(await candidateFiles(output)).includes(candidate))
      forbidden()
    return projectFile(output.dir, join('raw', candidate))
  }
  const audio = await wavPath(base, output, clip)
  if (!await fileExists(audio))
    throw new LocalVoiceoverError(404, '未找到配音文件')
  return audio
}

export async function resolveVoiceoverExport(repoRoot: string, specRel: string, backend: VoiceoverBackend | undefined, format: unknown) {
  const { output } = await openProject(repoRoot, specRel, backend)
  if (!output || (format !== 'manifest' && format !== 'srt'))
    throw new LocalVoiceoverError(404, '未找到可导出的配音产物')
  const file = format === 'manifest' ? output.manifest : output.srt
  if (!await fileExists(file))
    throw new LocalVoiceoverError(404, '未找到可导出的配音产物')
  return file
}

export function validateVoiceoverSlug(slug: string): string {
  const trimmed = slug.trim()
  if (!/^[a-z0-9][\w-]{1,63}$/i.test(trimmed))
    throw new LocalVoiceoverError(400, '项目代号需为 2–64 位字母、数字、连字符或下划线（如 demo-ep01）')
  return trimmed
}

export async function initVoiceoverStarterProject(repoRoot: string, rawSlug: string): Promise<VoiceoverProjectDetail> {
  const slug = validateVoiceoverSlug(rawSlug)
  const runner = join(repoRoot, 'tools/voiceover/run.py')
  if (!repoRoot || !await fileExists(runner))
    throw new LocalVoiceoverError(500, '未找到 tools/voiceover/run.py')
  const dir = await ensureToolDirectory(repoRoot, '.studio', 'voiceover')
  const target = join(dir, slug)
  try {
    await mkdir(target)
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST')
      throw new LocalVoiceoverError(409, `项目 ${slug} 已存在，请选择该项目或换一个代号`)
    throw error
  }
  try {
    await execFileAsync('python3', [runner, 'init', join(target, 'script.json')], { cwd: repoRoot, timeout: 30_000 })
  }
  catch (error) {
    await rmdir(target).catch(() => {})
    const detail = (error as Error & { stderr?: string }).stderr
    throw new LocalVoiceoverError(500, detail || '初始化失败，请检查 Python 环境和配音依赖')
  }
  return loadVoiceoverProjectDetail(repoRoot, `.studio/voiceover/${slug}/script.json`)
}

type Project = Awaited<ReturnType<typeof openProject>>

const BUILD_MARKER = '.studio-voiceover'

function inputDigests(spec: Spec) {
  const { clips, ...settings } = spec
  const common = JSON.stringify(settings)
  return Object.fromEntries(clips.map(clip => [
    clip.id,
    createHash('sha256').update(common).update(JSON.stringify(clip)).digest('hex'),
  ]))
}

async function previousDigests(dir: string): Promise<Record<string, string> | undefined> {
  const file = await projectFile(dir, BUILD_MARKER)
  if (!await fileExists(file))
    return
  const parsed = z.object({ version: z.literal(1), clips: z.record(z.string(), z.string()) }).safeParse(await readJson(file, MAX_SPEC_BYTES))
  return parsed.success ? parsed.data.clips : undefined
}

async function preparePartial(project: Project, stage: string, ids: string[]) {
  const { output, spec, base } = project
  if (!output)
    throw new LocalVoiceoverError(409, '请先用当前后端完成一次全量构建')
  const previous: Clip[] = []
  const digests = inputDigests(spec)
  const baseline = output.managed ? await previousDigests(output.dir) : undefined
  await mkdir(join(stage, 'audio'))
  await mkdir(join(stage, 'raw'))
  for (const item of spec.clips) {
    if (ids.includes(item.id))
      continue
    const clip = output.data.clips.find(c => c.id === item.id)
    if (!clip || clip.ttsText !== parseClipSpec(item).ttsText || !clip.units || !clip.captionCues || !clip.lipFrames)
      throw new LocalVoiceoverError(409, `${item.id} 缺少可复用的对齐结果或台词已变动，请全量构建`)
    if ((baseline && baseline[item.id] !== digests[item.id])
      || (item.captionPairs && JSON.stringify(item.captionPairs) !== JSON.stringify(clip.captionPairs))) {
      throw new LocalVoiceoverError(409, `${item.id} 的配音参数或字幕有改动，请全量构建`)
    }
    const source = await wavPath(base, output, clip)
    const path = `audio/${item.id}.wav`
    if (!await fileExists(source) || createHash('sha256').update(await readFile(source)).digest('hex') !== clip.sha256)
      throw new LocalVoiceoverError(409, `${item.id} 的音频缺失或校验不符，请全量构建`)
    await copyFile(source, join(stage, path))
    previous.push({ ...clip, path })
  }
  for (const name of await candidateFiles(output)) {
    if (previous.some(clip => clip.id === CANDIDATE.exec(name)?.[1]))
      await copyFile(join(output.dir, 'raw', name), join(stage, 'raw', name))
  }
  await writeFile(join(stage, 'voice-manifest.json'), JSON.stringify({ clips: previous }))
}

async function invoke(project: Project, args: string[], build = false) {
  const runner = join(project.root, 'tools/voiceover/run.py')
  if (!await fileExists(runner))
    throw new LocalVoiceoverError(500, '未找到 tools/voiceover/run.py')
  try {
    const result = await execFileAsync('python3', [runner, ...args], {
      cwd: project.root,
      maxBuffer: 16 * 1024 * 1024,
      timeout: build ? 900_000 : 30_000,
    })
    return { exitCode: 0, stdout: result.stdout.trim(), stderr: result.stderr.trim() }
  }
  catch (error) {
    const err = error as Error & { code?: number | string, killed?: boolean, stderr?: string, stdout?: string }
    return {
      exitCode: typeof err.code === 'number' ? err.code : 1,
      stdout: err.stdout?.trim() ?? '',
      stderr: err.killed ? '配音命令超时，已终止。' : err.stderr?.trim() || err.message,
    }
  }
}

async function build(project: Project, backend: VoiceoverBackend, request: VoiceoverRunRequest) {
  const ids = request.onlyIds
  if (ids && (!ids.length || ids.some(id => !project.spec.clips.some(clip => clip.id === id))))
    throw new LocalVoiceoverError(400, '请指定脚本中存在的片段')
  if (activeBuilds.has(project.absPath))
    throw new LocalVoiceoverError(409, '该项目正在构建，请稍后刷新')
  activeBuilds.add(project.absPath)
  let stage: string | undefined
  try {
    const parent = await ensureToolDirectory(project.base, 'build', buildFolder(project.absPath))
    const target = join(parent, backend)
    const existing = await lstat(target).catch(() => null)
    if (existing && (!existing.isDirectory() || !await previousDigests(target)))
      throw new LocalVoiceoverError(409, '输出目录中有其他文件，请检查工程目录')
    stage = await mkdtemp(join(parent, '.run-'))
    const args = ['build', project.absPath, '--backend', backend, '--out-dir', stage, '--keep-raw']
    if (ids) {
      await preparePartial(project, stage, ids)
      args.push('--only', ...ids)
    }
    if (request.autoHeal === false)
      args.push('--no-auto-heal')
    const result = await invoke(project, args, true)
    if (result.exitCode)
      return result
    const manifest = manifestSchema.parse(await readJson(join(stage, 'voice-manifest.json'), MAX_MANIFEST_BYTES))
    if (manifest.backend !== backend || manifest.clips.length !== project.spec.clips.length)
      throw new LocalVoiceoverError(500, '配音清单与所选工程不一致')
    for (const clip of manifest.clips)
      await rm(join(stage, 'raw', `${clip.id}_stitched.wav`), { force: true })
    if (JSON.stringify(await readSpec(project.absPath)) !== JSON.stringify(project.spec))
      throw new LocalVoiceoverError(409, '构建过程中脚本发生了变化，已保留上次结果，请刷新后重试')
    await writeFile(join(stage, BUILD_MARKER), JSON.stringify({ version: 1, clips: inputDigests(project.spec) }))
    const backup = `${stage}-previous`
    if (existing)
      await rename(target, backup)
    try {
      await rename(stage, target)
    }
    catch (error) {
      if (existing)
        await rename(backup, target)
      throw error
    }
    result.stdout = result.stdout.replaceAll(stage, target)
    stage = undefined
    if (existing)
      await rm(backup, { recursive: true, force: true })
    return result
  }
  finally {
    activeBuilds.delete(project.absPath)
    if (stage)
      await rm(stage, { recursive: true, force: true })
  }
}

export async function runVoiceoverCli(repoRoot: string, request: VoiceoverRunRequest): Promise<VoiceoverRunResult> {
  const { command } = request
  const project = await openProject(repoRoot, request.specPath, request.backend)
  const backend = request.backend ?? project.output?.data.backend ?? 'breeze-mlx'
  const startedAt = Date.now()
  let result: Awaited<ReturnType<typeof invoke>>
  let violations: VoiceoverRunResult['violations']
  switch (command) {
    case 'validate':
      result = await invoke(project, ['validate', project.absPath])
      break
    case 'check': {
      const output = project.output
      if (!output)
        throw new LocalVoiceoverError(400, '请先生成配音清单')
      for (const clip of output.data.clips)
        await wavPath(project.base, output, clip)
      result = await invoke(project, ['check', output.manifest, '--spec', project.absPath, '--base-dir', project.base, '--json'])
      if (result.stdout.startsWith('{')) {
        const response = z.object({ violations: z.array(z.object({ clipId: z.string(), gate: z.string(), message: z.string() })) }).parse(JSON.parse(result.stdout))
        violations = response.violations
        result.stdout = violations.length
          ? violations.map(item => `[${item.gate}] ${item.clipId} · ${item.message}`).join('\n')
          : '现有数据中未发现音频文件、哈希、字幕时间或语音门禁异常。'
      }
      break
    }
    case 'build':
      result = await build(project, backend, request)
      break
    default:
      throw new LocalVoiceoverError(400, '不支持的配音命令')
  }
  return {
    ...result,
    command,
    durationMs: Date.now() - startedAt,
    ok: result.exitCode === 0,
    project: await loadVoiceoverProjectDetail(project.root, project.relPath, backend),
    violations,
  }
}
