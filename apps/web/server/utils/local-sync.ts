import type {
  SyncCommandName,
  SyncRunResult,
  SyncTargetName,
  SyncTargetSummary,
} from '../../shared/local-tools'
import { execFile } from 'node:child_process'
import { realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const ALL_TARGETS: readonly SyncTargetName[] = ['control', 'assets', 'models', 'references']
const VALID_COMMANDS = new Set<SyncCommandName>(['status', 'push', 'pull'])
const CHANGE_FIELDS = {
  newLocal: '新增',
  modifiedLocal: '修改',
  missingLocal: '本地缺失',
  uploaded: '上传',
  updated: '云端更新',
  downloaded: '下载',
  overwritten: '本地覆盖',
} as const
let syncing = false

export class LocalSyncError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.name = 'LocalSyncError'
    this.statusCode = statusCode
  }
}

export function normalizeSyncTargets(input?: unknown): SyncTargetName[] {
  if (input === undefined)
    return [...ALL_TARGETS]

  const rawList = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(',').map(item => item.trim())
      : []

  if (!rawList.length)
    throw new LocalSyncError(400, '请至少选择一个同步范围')

  const result: SyncTargetName[] = []
  for (const item of rawList) {
    if (typeof item !== 'string' || !ALL_TARGETS.includes(item as SyncTargetName))
      throw new LocalSyncError(400, `未知同步目标：${String(item)}（可选：control, assets, models, references）`)
    if (!result.includes(item as SyncTargetName))
      result.push(item as SyncTargetName)
  }
  return result
}

function asArrayLength(value: unknown): number {
  return Array.isArray(value) ? value.length : 0
}

function mapTargetSummary(target: SyncTargetName, raw: unknown): SyncTargetSummary {
  const record = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {}
  const conflicts = Array.isArray(record.conflicts)
    ? record.conflicts.map((item) => {
        if (item && typeof item === 'object' && 'path' in item)
          return String((item as { path?: unknown }).path ?? '')
        return String(item)
      }).filter(Boolean)
    : undefined

  return {
    conflicts: conflicts?.length ? conflicts : undefined,
    changes: Object.entries(CHANGE_FIELDS).flatMap(([key, label]) => {
      const paths = record[key]
      return Array.isArray(paths) && paths.length ? [{ label, paths: paths.map(String) }] : []
    }),
    downloaded: Array.isArray(record.downloaded) ? record.downloaded.length : undefined,
    dryRun: typeof record.dryRun === 'boolean' ? record.dryRun : undefined,
    missingLocal: asArrayLength(record.missingLocal),
    modifiedLocal: asArrayLength(record.modifiedLocal),
    newLocal: asArrayLength(record.newLocal),
    overwritten: Array.isArray(record.overwritten) ? record.overwritten.length : undefined,
    skipped: Array.isArray(record.skipped) ? record.skipped.length : undefined,
    target,
    unchanged: asArrayLength(record.unchanged),
    updated: Array.isArray(record.updated) ? record.updated.length : undefined,
    uploaded: Array.isArray(record.uploaded) ? record.uploaded.length : undefined,
  }
}

export function parseSyncCliPayload(raw: unknown, dryRun: boolean): SyncRunResult {
  if (!raw || typeof raw !== 'object')
    throw new LocalSyncError(500, '同步脚本返回格式无效')
  const record = raw as Record<string, unknown>
  const command = record.command as SyncCommandName
  if (!VALID_COMMANDS.has(command))
    throw new LocalSyncError(500, '同步脚本返回未知命令')
  const targets = normalizeSyncTargets(record.targets)
  const results = (record.results && typeof record.results === 'object')
    ? record.results as Record<string, unknown>
    : {}

  if (!Array.isArray(record.targets) || targets.some(target => !results[target] || typeof results[target] !== 'object'))
    throw new LocalSyncError(500, '同步结果缺少所选范围')
  return {
    available: true,
    command,
    dryRun,
    hasConflicts: Boolean(record.hasConflicts),
    items: targets.map(target => mapTargetSummary(target, results[target])),
    targets,
  }
}

export async function runLocalSync(
  repoRoot: string,
  options: {
    command: SyncCommandName
    dryRun?: boolean
    targets?: unknown
  },
): Promise<SyncRunResult> {
  if (!VALID_COMMANDS.has(options.command))
    throw new LocalSyncError(400, `不支持的同步操作：${String(options.command)}`)
  if (options.command !== 'status' && !Array.isArray(options.targets))
    throw new LocalSyncError(400, '请显式选择同步范围')
  const targets = normalizeSyncTargets(options.targets)
  const dryRun = options.command !== 'status' && options.dryRun !== false
  if (syncing)
    throw new LocalSyncError(409, '同步任务正在执行，请稍后重试')

  if (!repoRoot) {
    return {
      available: false,
      command: options.command,
      dryRun,
      error: '未配置 Studio 本地仓库根目录',
      hasConflicts: false,
      items: [],
      targets,
    }
  }

  const root = resolve(repoRoot)
  const scriptPath = join(root, 'scripts/sync/all.mjs')
  const args = [scriptPath, options.command, '--only', targets.join(','), '--json']
  if (dryRun)
    args.push('--dry-run')

  let stdout = ''
  try {
    syncing = options.command !== 'status'
    args[0] = await realpath(scriptPath)
    const res = await execFileAsync(process.execPath, args, {
      cwd: root,
      maxBuffer: 8 * 1024 * 1024,
      timeout: options.command === 'status' ? 60_000 : 900_000,
    })
    stdout = res.stdout
  }
  catch (error) {
    const execError = error as Error & { code?: number | string, stderr?: string, stdout?: string }
    // `pull` exits 1 on conflicts while still printing valid JSON payload to stdout.
    if (options.command === 'pull' && execError.code === 1 && execError.stdout?.trim().startsWith('{')) {
      stdout = execError.stdout
    }
    else {
      const message = String(execError.stderr || execError.message || '同步命令执行失败').trim()
      return {
        available: false,
        command: options.command,
        dryRun,
        error: message,
        hasConflicts: false,
        items: [],
        targets,
      }
    }
  }
  finally {
    if (options.command !== 'status')
      syncing = false
  }

  try {
    const payload = parseSyncCliPayload(JSON.parse(stdout), dryRun)
    if (payload.command !== options.command || payload.targets.join() !== targets.join())
      throw new LocalSyncError(500, '同步结果与所选操作不一致')
    return payload
  }
  catch (error) {
    return {
      available: false,
      command: options.command,
      dryRun,
      error: error instanceof Error ? error.message : '无法解析同步脚本 JSON 输出',
      hasConflicts: false,
      items: [],
      targets,
    }
  }
}
