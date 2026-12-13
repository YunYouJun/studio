import type { Drive } from './drive'
import type { Control } from './source'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { releaseRequest } from '../../../shared/drive-releases'
import { agentProjects, reviewPack } from '../agent-review'
import { readCalls, traceCall } from '../agent-trace'
import { folderMime } from './drive'
import { runRelease, syncAutomatic } from './service'
import { archivedRoot, digest, ReleaseError } from './source'

interface Row { name: string, parent: string, mimeType: string, bytes: string }
class FakeDrive implements Drive {
  rows = new Map<string, Row>()
  writes: string[] = []
  counter = 0
  fail = ''
  get(id: string) {
    const row = this.rows.get(id)
    if (!row)
      throw new Error('unexpected missing file')
    return row
  }

  insert(parent: string, name: string, bytes: string, mimeType = 'application/octet-stream') {
    const id = `id${++this.counter}`
    this.rows.set(id, { parent, name, bytes, mimeType })
    this.writes.push(name)
    return id
  }

  async root() { return 'root' }
  async list(parent: string) {
    return [...this.rows].filter(([, f]) => f.parent === parent).map(([id, f]) => ({ id, ...f }))
  }

  async mkdir(parent: string, name: string) { return this.insert(parent, name, '', folderMime) }
  async upload(parent: string, path: string) { return this.insert(parent, basename(path), await readFile(path, 'utf8')) }
  async update(id: string, path: string) {
    if (this.fail === basename(path))
      throw new ReleaseError('interrupted')
    this.get(id).bytes = await readFile(path, 'utf8')
    this.writes.push(basename(path))
  }

  async copy(id: string, parent: string, name: string) { return this.insert(parent, name, this.get(id).bytes) }
  async trash(id: string) {
    if (this.fail === 'trash')
      throw new ReleaseError('trash interrupted')
    this.writes.push(`trash:${id}`)
    this.rows.delete(id)
  }

  async hash(id: string) { return digest(this.get(id).bytes) }
}

const revision = 'a'.repeat(40)
const policy = { projectId: 'studio', keep: 3, automatic: false } as const
const controls = ['first', 'second', 'other'].map((id, i) => ({
  projectId: i === 2 ? 'other-project' : 'studio',
  id,
  createdAt: `2026-01-0${i + 1}T12:00:00Z`,
  title: id,
  contentRef: { commitSha: revision },
})) as Control[]
let root: string
let drive: FakeDrive
function context() {
  return { root, controls, owner: 'owner', drive }
}
async function pack(n: number, campaignId = 'first', failures: string[] = [], rev = revision) {
  const version = `v${n}`
  const dir = join(root, '.studio/publish', campaignId, version)
  const video = campaignId + version
  const sha256 = digest(video)
  const asset = { id: 'horizontal', bytes: video.length, frames: 12, localPath: 'full/movie.mp4', sha256, captions: ['full/zh.srt'], qa: 'qa/report.json' }
  const entries = {
    'full/movie.mp4': video,
    'full/zh.srt': 'shared',
    'covers/card.png': 'cover',
    'qa/report.json': JSON.stringify({ file: 'movie.mp4', sizeBytes: asset.bytes, decodedFrames: 12, failures, sha256 }),
    'publication-preparation.json': JSON.stringify({ campaignId, sourceRevision: rev, version, assets: [asset] }),
    'secrets.env': 'never upload',
  }
  for (const sub of ['full', 'qa', 'covers']) await mkdir(join(dir, sub), { recursive: true })
  for (const [file, bytes] of Object.entries(entries)) await writeFile(join(dir, file), bytes)
  await writeFile(join(dir, 'SHA256SUMS'), Object.entries(entries).map(([file, bytes]) => `${digest(bytes)}  ${file}`).join('\n'))
  return dir
}

async function plan(keep: 1 | 3 = 3, automatic = false, projectId = 'studio') {
  const args = { keep, automatic, projectId }
  const p = await runRelease(context(), { action: 'preview', ...args })
  if (!('candidate' in p))
    throw new Error('missing preview')
  return { ...p, apply: () => runRelease(context(), { action: 'apply', ...args, planId: p.planId! }) }
}
const files = (name: string) => [...drive.rows].filter(([, f]) => f.name === name)
function index() {
  return JSON.parse(files('MANIFEST.json')[0]![1].bytes)
}

describe('project Drive releases', () => {
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'studio-drive-test-'))
    drive = new FakeDrive()
  })
  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('serves only verified movies belonging to the supplied owner and invalidates stale bytes', async () => {
    const dir = await pack(11)
    await pack(9)
    const projects = await agentProjects(root, controls)
    expect(projects[0]).toMatchObject({ projectId: 'studio', version: 'v11' })
    expect(projects[1]?.version).toBeUndefined()
    const { review, videoPath } = await reviewPack(root, controls, 'studio')
    expect(review.videos).toHaveLength(1)
    const movie = review.videos[0]!
    expect(JSON.stringify(review)).not.toContain(dir)
    expect(videoPath(movie.id, movie.sha256)).toBe(await realpath(join(dir, 'full/movie.mp4')))
    expect(() => videoPath(movie.id, '0'.repeat(64))).toThrow('版本已变化')
    expect(() => videoPath('../secrets.env', movie.sha256)).toThrow('版本已变化')
    await expect(reviewPack(root, [], 'studio')).rejects.toThrow('暂无')
    await writeFile(join(dir, 'full/movie.mp4'), 'firstv22')
    await expect(reviewPack(root, controls, 'studio')).rejects.toThrow('校验未通过')
    expect(drive.writes).toHaveLength(0)
  })

  it('records calls with project and owner isolation, omitting results and raw errors', async () => {
    await pack(2)
    await runRelease({ ...context(), source: 'MCP' }, { action: 'preview', ...policy })
    const meta = { source: 'CLI' as const, command: 'pnpm test', projectId: 'studio' }
    await traceCall(context(), meta, async () => ({ private: 'secret-value', blocked: 'not ready' }))
    await expect(traceCall(context(), meta, async () => {
      throw new Error('secret-value')
    })).rejects.toThrow('secret-value')
    const rows = await readCalls(context(), 'studio')
    expect(rows.map(r => r.status)).toEqual(['failed', 'blocked', 'ok'])
    expect(rows[2]).toMatchObject({ source: 'MCP', command: 'studio_drive_preview' })
    expect(JSON.stringify(rows)).not.toContain('secret-value')
    expect(await readCalls(context(), 'other-project')).toEqual([])
    expect(await readCalls({ root, owner: 'other' }, 'studio')).toEqual([])
  })

  it('checks archived Drive root ownership and refuses conflicting folders', async () => {
    const first = await pack(1)
    const second = await pack(2, 'second')
    const record = (dir: string, campaignId: string, id: string) => writeFile(join(dir, '../drive-archive.json'), JSON.stringify({
      campaignId,
      folders: { videosRoot: { name: 'YunYouJun-Videos', id } },
    }))
    await record(first, 'first', 'root1')
    expect(await archivedRoot(root, [])).toBeUndefined()
    expect(await archivedRoot(root, controls)).toBe('root1')
    await record(second, 'second', 'root2')
    await expect(archivedRoot(root, controls)).rejects.toThrow('多个')
  })

  it('retains three complete snapshots and stable latest IDs, without trashing shared files', async () => {
    await pack(9)
    const first = await plan()
    expect(drive.writes).toEqual([])
    expect(first.files).toHaveLength(3)
    await first.apply()
    const currentId = files('horizontal.mp4')[0]![0]
    const indexId = files('MANIFEST.json')[0]![0]
    const unrelated = drive.insert(drive.get(indexId).parent, 'manual.mp4', 'do not touch')
    const writes = drive.writes.length
    await (await plan()).apply()
    expect(drive.writes).toHaveLength(writes)
    for (const n of [10, 11, 12]) {
      await pack(n)
      const next = await plan()
      expect(next.files.filter(f => f.action === 'update').length).toBe(1)
      await next.apply()
    }
    expect(files('secrets.env')).toHaveLength(0)
    expect(drive.get(currentId).bytes).toBe('firstv12')
    expect(files('MANIFEST.json')[0]![0]).toBe(indexId)
    expect(index().versions.map((v: { version: string }) => v.version)).toEqual(['v12', 'v11', 'v10'])
    for (const v of index().versions) {
      for (const f of v.files) expect(await drive.hash(f.driveFileId)).toBe(f.sha256)
    }
    expect([...drive.rows.values()].some(f => f.bytes === 'firstv9')).toBe(false)
    expect(drive.get(unrelated).bytes).toBe('do not touch')
    expect(files('full-zh.srt')).toHaveLength(1)
    const single = await plan(1)
    expect(single.expired).toEqual(['first/v11', 'first/v10'])
    await single.apply()
    expect(index().versions).toHaveLength(1)
    expect([...drive.rows.values()].filter(f => f.name.endsWith('.mp4'))).toHaveLength(2)
  })

  it('scopes opt-in and pause to projects and orders campaigns before version numbers', async () => {
    await pack(100)
    await pack(8, 'other')
    await syncAutomatic(context())
    expect(drive.writes).toHaveLength(0)
    await (await plan(3, true)).apply()
    await pack(1, 'second')
    await syncAutomatic(context())
    expect(index().versions.map((v: { version: string }) => v.version)).toEqual(['v1', 'v100'])
    expect(files('other-project')).toHaveLength(0)
    await runRelease(context(), { action: 'pause', projectId: 'studio' })
    await pack(2, 'second')
    await syncAutomatic(context())
    expect(drive.get(files('horizontal.mp4')[0]![0]).bytes).toBe('secondv1')
    await (await plan(1, false, 'other-project')).apply()
    expect(files('MANIFEST.json')).toHaveLength(2)
    expect(index().versions).toHaveLength(2)
  })

  it('rejects tampered bytes, symlinks, failed QA, missing ownership and stale sources', async () => {
    const dir = await pack(1)
    await writeFile(join(dir, 'full/movie.mp4'), 'changed')
    await expect(plan()).rejects.toThrow('校验未通过')
    await rm(join(dir, 'full/movie.mp4'))
    await symlink(join(dir, 'secrets.env'), join(dir, 'full/movie.mp4'))
    await expect(plan()).rejects.toThrow('符号链接')
    await pack(2, 'first', ['failed'])
    await expect(plan()).rejects.toThrow('质检未通过')
    await pack(3, 'first', [], 'b'.repeat(40))
    await expect(plan()).rejects.toThrow('来源版本')
    await expect(plan(3, false, 'unknown')).rejects.toThrow('未找到')
    expect(drive.writes).toEqual([])
  })

  it('fails closed if the preview, remote manifest, or tracked files changed', async () => {
    await pack(1)
    const stale = await plan()
    await pack(2)
    await expect(stale.apply()).rejects.toThrow('已过期')
    await (await plan()).apply()
    const [id, row] = files('MANIFEST.json')[0]!
    const original = row.bytes
    row.bytes = 'external modification'
    expect((await plan()).blocked).toContain('不一致')
    drive.get(id).bytes = original
    drive.get(files('horizontal.mp4')[0]![0]).bytes = 'manually replaced'
    await pack(3)
    expect((await plan()).blocked).toContain('校验失败')
    expect(drive.writes.filter(v => v.startsWith('trash'))).toEqual([])
  })

  it('resumes the interrupted version before advancing to a newer pack', async () => {
    await pack(1)
    await (await plan(3, true)).apply()
    await pack(2)
    drive.fail = 'horizontal.mp4'
    await syncAutomatic(context())
    await pack(3)
    drive.fail = ''
    expect((await plan()).candidate).toBe('first/v2')
    await syncAutomatic(context())
    expect(index().versions[0].version).toBe('v2')
    await syncAutomatic(context())
    expect(index().versions[0].version).toBe('v3')
  })

  it('recovers interrupted updates and cleanup without losing backups or deleting unrelated files', async () => {
    await pack(1)
    await (await plan()).apply()
    await pack(2)
    drive.fail = 'horizontal.mp4'
    await expect((await plan()).apply()).rejects.toThrow('interrupted')
    expect(index().versions[0].version).toBe('v1')
    drive.fail = 'MANIFEST.json'
    await expect((await plan()).apply()).rejects.toThrow('interrupted')
    expect(drive.writes.filter(v => v.startsWith('trash'))).toHaveLength(0)
    drive.fail = 'trash'
    await expect((await plan(1)).apply()).rejects.toThrow('trash interrupted')
    expect(index().versions[0].version).toBe('v2')
    const retry = await plan(1)
    expect(retry.cleanupPending).toBe(1)
    drive.fail = ''
    await retry.apply()
    expect((await plan()).cleanupPending).toBe(0)
    expect(files('horizontal.mp4')).toHaveLength(1)
  })

  it('rejects arbitrary paths, policy values and write requests without a plan', () => {
    expect(releaseRequest.safeParse({ action: 'preview', ...policy, dir: '/tmp' }).success).toBe(false)
    expect(releaseRequest.safeParse({ action: 'preview', ...policy, keep: 0 }).success).toBe(false)
    expect(releaseRequest.safeParse({ action: 'pause', projectId: '../other' }).success).toBe(false)
    expect(releaseRequest.safeParse({ action: 'apply', ...policy }).success).toBe(false)
  })
})
