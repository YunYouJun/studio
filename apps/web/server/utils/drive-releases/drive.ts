import type { CallStep } from '../../../shared/agent'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { check, fileHash, ReleaseError } from './source'

export interface DriveItem { id: string, name: string, mimeType: string }
export interface Drive {
  root: () => Promise<string>
  list: (parent: string) => Promise<DriveItem[]>
  mkdir: (parent: string, name: string) => Promise<string>
  hash: (id: string) => Promise<string>
  upload: (parent: string, path: string) => Promise<string>
  update: (id: string, path: string) => Promise<void>
  copy: (id: string, parent: string, name: string) => Promise<string>
  trash: (id: string) => Promise<void>
}

export const folderMime = 'application/vnd.google-apps.folder'
const execute = promisify(execFile)
const idPattern = /^\w[\w-]{2,}$/
function driveId(value: unknown): string {
  check(typeof value === 'string' && idPattern.test(value), 'Drive 未返回有效文件 ID')
  return value
}

export function gdriveBinary() {
  return process.env.GDRIVE_BIN || ['antigravity-cli', 'antigravity']
    .map(dir => join(homedir(), '.gemini', dir, 'plugin_bin/gdrive/gdrive'))
    .find(path => existsSync(path)) || 'gdrive'
}

export function createDrive(bin = gdriveBinary(), options: { archivedRoot?: () => Promise<string | undefined>, steps?: CallStep[] } = {}): Drive {
  async function run(args: string[]) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await once(args)
      }
      catch (error) {
        if (args[0] !== 'readonly' || !(error instanceof DriveQuotaError) || attempt >= 2)
          throw error
        await delay(2000 * (attempt + 1))
      }
    }
  }
  class DriveQuotaError extends ReleaseError {}
  async function once(args: string[]) {
    const start = Date.now()
    let ok = false
    try {
      const { stdout } = await execute(bin, [...args, '--json'], {
        timeout: 900_000,
        maxBuffer: 8 * 1024 * 1024,
      })
      ok = true
      if (['update', 'trash', 'download'].includes(args[1]!))
        return
      if (args[0] === 'mutate' && !stdout.trimStart().startsWith('{')) {
        const id = /\bID:\s*([\w-]+)/u.exec(stdout)?.[1]
        return { id }
      }
      return stdout.trim() ? JSON.parse(stdout) : null
    }
    catch (error) {
      ok = false
      const message = (error as { stderr?: string }).stderr ?? ''
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new ReleaseError('未找到 gdrive，请为 Studio 设置 GDRIVE_BIN')
      if (/quota exceeded|rate.?limit|429/i.test(message))
        throw new DriveQuotaError('Google Drive 请求达到配额限制，请稍后重试')
      if (/credentials|login|unauthenticated|oauth|invalid_grant|access.token|401/i.test(message))
        throw new ReleaseError('Google Drive 尚未连接或登录已过期，请在 Studio 所用的 gdrive 执行 auth login')
      throw new ReleaseError(`Google Drive 操作失败（${args[1]}），请检查网络、权限和 CLI 版本后重试`)
    }
    finally {
      options.steps?.push({ command: `gdrive ${args[0]} ${args[1]}`, durationMs: Date.now() - start, ok })
    }
  }
  async function create(args: string[]) {
    const row = await run(['mutate', ...args])
    return driveId(row?.id ?? row?.file?.id)
  }
  const checked = new Set<string>()
  async function checkSharing(id: string) {
    if (checked.has(id))
      return
    const result = await run(['readonly', 'permissions', driveId(id)])
    const permissions = Array.isArray(result) ? result : result?.permissions
    check(Array.isArray(permissions) && permissions.length && permissions.every(p => p?.type === 'user' || p?.type === 'group'), '无法确认 Drive 权限或存在公开、全域共享，请先检查共享范围')
    checked.add(id)
  }
  return {
    async root() {
      const name = 'YunYouJun-Videos'
      const items = await run(['readonly', 'search', '--name-exact', name])
      check(Array.isArray(items), 'Drive 未返回根目录列表')
      const roots = items.filter(i => i.name === name && i.mimeType === folderMime)
      if (!roots.length) {
        const id = await options.archivedRoot?.()
        check(id, '当前 Drive 未找到 YunYouJun-Videos，请核对账号和文件夹')
        const folder = await run(['readonly', 'info', driveId(id)])
        check(folder?.id === id && folder.name === name && folder.mimeType === folderMime && !folder.trashed, '历史归档中的 Drive 根目录已变化')
        return id
      }
      check(roots.length === 1, '请确认 Google Drive 中有且仅有一个 YunYouJun-Videos 文件夹')
      return driveId(roots[0].id)
    },
    async list(parent) {
      await checkSharing(parent)
      const rows = await run(['readonly', 'ls', driveId(parent), '--max', '0'])
      check(Array.isArray(rows) && rows.every(i => i && driveId(i.id) && typeof i.name === 'string' && typeof i.mimeType === 'string'), 'Drive 文件列表异常')
      return rows
    },
    mkdir: (parent, name) => create(['mkdir', name, '--parent', driveId(parent)]),
    upload: (parent, path) => create(['upload', path, '--parent', driveId(parent)]),
    copy: (id, parent, name) => create(['cp', driveId(id), name, '--parent', driveId(parent)]),
    async update(id, path) {
      await checkSharing(id)
      await run(['mutate', 'update', driveId(id), path])
    },
    async trash(id) { await run(['mutate', 'trash', driveId(id)]) },
    async hash(id) {
      const info = await run(['readonly', 'info', driveId(id)])
      const checksum = info?.sha256Checksum ?? info?.file?.sha256Checksum
      if (typeof checksum === 'string' && /^[a-f0-9]{64}$/i.test(checksum))
        return checksum.toLowerCase()
      // Older CLI builds omit Drive's SHA-256. Verify the bytes instead of trusting size or name.
      const dir = await mkdtemp(join(tmpdir(), 'studio-drive-check-'))
      try {
        const path = join(dir, 'asset')
        await run(['readonly', 'download', id, '--out', path])
        return await fileHash(path)
      }
      finally {
        await rm(dir, { recursive: true, force: true })
      }
    },
  }
}
