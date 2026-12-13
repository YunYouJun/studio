import type { CampaignControlRecord } from '@yunyoujun/studio-core'
import type { ReviewVideo } from '../../../shared/agent'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { z } from 'zod'
import { projectKey } from '../../../shared/drive-releases'

export class ReleaseError extends Error {}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok)
    throw new ReleaseError(message)
}
export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}
export async function fileHash(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path))
    hash.update(chunk)
  return hash.digest('hex')
}

const sha = z.string().regex(/^[a-f0-9]{64}$/)
const positive = z.number().int().positive()
const media = z.object({
  id: projectKey,
  localPath: z.string().regex(/^(?:full|short)\/[\w.-]+\.mp4$/i),
  bytes: positive,
  frames: positive,
  width: positive.optional(),
  height: positive.optional(),
  fps: z.number().positive().optional(),
  seconds: z.number().positive().optional(),
  sha256: sha,
  qa: z.string().regex(/^qa\/[\w.-]+\.json$/),
  captions: z.array(z.string().regex(/^(?:full|short)\/[\w.-]+\.srt$/)).default([]),
})
const manifest = z.object({
  version: z.string().regex(/^v[1-9]\d{0,8}$/),
  campaignId: projectKey,
  projectId: projectKey.optional(),
  sourceRevision: z.string().regex(/^[a-f0-9]{40,64}$/),
  assets: z.array(media).min(1),
})

export interface Version {
  campaignId: string
  createdAt: string
  version: string
  sourceRevision: string
}
export interface Candidate extends Version {
  projectId: string
  dir: string
  title: string
}
export function label(item: Version) {
  return `${item.campaignId}/${item.version}`
}
export function order(a: Version, b: Version) {
  if (a.campaignId === b.campaignId)
    return Number(b.version.slice(1)) - Number(a.version.slice(1))
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.campaignId.localeCompare(a.campaignId)
}

export type Control = Pick<CampaignControlRecord, 'id' | 'projectId' | 'title' | 'createdAt' | 'contentRef'>

async function safeFile(dir: string, relative: string) {
  const path = resolve(dir, relative)
  check(await realpath(path) === path && (await lstat(path)).isFile(), '定稿包内不允许符号链接或特殊文件')
  return path
}

async function directories(dir: string) {
  const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (error.code === 'ENOENT')
      return []
    throw error
  })
  return entries.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name)
}

// A folder shared directly with the account can be readable by ID but absent from search.
export async function archivedRoot(root: string, controls: Control[]) {
  const publish = resolve(await realpath(root), '.studio/publish')
  const ids = new Set<string>()
  for (const folder of await directories(publish)) {
    const archive = await safeFile(join(publish, folder), 'drive-archive.json')
      .then(path => readFile(path, 'utf8'))
      .then(raw => JSON.parse(raw))
      .catch(() => undefined)
    const ref = archive?.folders?.videosRoot
    if (ref?.name === 'YunYouJun-Videos' && typeof ref.id === 'string' && controls.some(c => c.id === archive.campaignId))
      ids.add(ref.id)
  }
  check(ids.size <= 1, '本机归档指向多个 Drive 根目录，已停止同步')
  return [...ids][0]
}

// Discover only versioned publication packs. The control record determines ownership and order.
export async function candidates(root: string, controls: Control[], pending = new Map<string, string>()) {
  const publish = resolve(await realpath(root), '.studio/publish')
  const found = new Map<string, Candidate>()
  for (const folder of await directories(publish)) {
    const parent = join(publish, folder)
    for (const version of await directories(parent)) {
      if (!/^v[1-9]\d{0,8}$/.test(version))
        continue
      const dir = join(parent, version)
      if (await realpath(dir) !== dir)
        continue
      const raw = await safeFile(dir, 'publication-preparation.json').then(path => readFile(path, 'utf8')).catch(() => '')
      let data
      try {
        data = JSON.parse(raw)
      }
      catch { continue }
      const c = controls.find(row => row.id === data?.campaignId)
      if (!c?.projectId || !projectKey.safeParse(c.projectId).success || !projectKey.safeParse(c.id).success)
        continue
      const item = { dir, version, title: c.title, projectId: c.projectId, campaignId: c.id, createdAt: c.createdAt, sourceRevision: c.contentRef?.commitSha ?? '' }
      const retry = pending.get(item.projectId)
      if (retry && retry !== label(item))
        continue
      const previous = found.get(c.projectId)
      check(!previous || label(previous) !== label(item), '同一企划有重复版本，请先整理本地定稿包')
      if (!previous || order(item, previous) < 0)
        found.set(c.projectId, item)
    }
  }
  return found
}

export interface LocalFile {
  name: string
  bytes: number
  sha256: string
  path: string
  video?: Omit<ReviewVideo, 'url' | 'bytes' | 'sha256'>
}

export async function validatePack(item: Candidate, stage?: string, hashFile = fileHash) {
  const { dir } = item
  check(await realpath(dir) === dir, '定稿目录已变更')
  const sums = new Map<string, string>()
  const lines = await readFile(await safeFile(dir, 'SHA256SUMS'), 'utf8')
  for (const line of lines.trimEnd().split(/\r?\n/)) {
    const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(line)
    check(m && !sums.has(m[2]!), 'SHA256SUMS 格式无效或存在重复文件')
    sums.set(m[2]!, m[1]!)
  }
  async function verifiedJson(relative: string) {
    const raw = await readFile(await safeFile(dir, relative), 'utf8')
    check(digest(raw) === sums.get(relative), `校验未通过 · ${relative}`)
    return JSON.parse(raw)
  }
  const parsed = manifest.safeParse(await verifiedJson('publication-preparation.json'))
  check(parsed.success, '定稿包缺少成片、版本或质检信息')
  const pack = parsed.data
  check(pack.version === item.version && pack.campaignId === item.campaignId && (!pack.projectId || pack.projectId === item.projectId)
    && pack.sourceRevision === item.sourceRevision, '定稿包与 Studio 当前采纳的企划、项目或来源版本不一致')
  const files = new Map<string, LocalFile>()
  async function add(relative: string, name: string) {
    const source = await safeFile(dir, relative)
    const key = name.toLowerCase()
    const existing = files.get(key)
    if (existing) {
      check(existing.path === source && name.endsWith('.srt'), '定稿文件名重复')
      return
    }
    const path = stage ? join(stage, name) : source
    if (stage)
      await copyFile(source, path)
    const bytes = (await lstat(path)).size
    const sha256 = await hashFile(path)
    check(bytes > 0 && sha256 === sums.get(relative), `校验未通过 · ${relative}`)
    files.set(key, { name, bytes, sha256, path: source })
  }
  for (const asset of pack.assets) {
    const qa = await verifiedJson(asset.qa)
    check(qa?.sha256 === asset.sha256 && qa.file === basename(asset.localPath) && qa.decodedFrames === asset.frames
      && qa.sizeBytes === asset.bytes && Array.isArray(qa.failures) && !qa.failures.length
      && asset.sha256 === sums.get(asset.localPath), `成片质检未通过 · ${asset.id}`)
    const name = `${asset.id}.mp4`
    await add(asset.localPath, name)
    const file = files.get(name.toLowerCase())
    check(file?.bytes === asset.bytes, '成片大小不符')
    const { id, width, height, fps, seconds } = asset
    file.video = { id, short: asset.localPath.startsWith('short/'), width, height, fps, seconds }
    for (const caption of asset.captions)
      await add(caption, caption.replace('/', '-'))
  }
  for (const path of sums.keys()) {
    if (/^covers\/[a-z0-9][\w.-]*\.(?:png|jpe?g|webp)$/i.test(path))
      await add(path, path.replace('/', '-'))
  }
  return [...files.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}
