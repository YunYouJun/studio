import type { AgentCall, AgentSource, CallStep } from '../../shared/agent'
import type { LocalCodexConversation } from '../../shared/local-codex'
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest, ReleaseError } from './drive-releases/source'
import { withLocalControlLock } from './local-control-lock'

interface Scope { root: string, owner: string }
const directory = (scope: Scope) => join(scope.root, '.studio/agent-traces', digest(scope.owner))

async function recent(scope: Scope): Promise<AgentCall[]> {
  try {
    return JSON.parse(await readFile(join(directory(scope), 'calls.json'), 'utf8'))
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return []
    throw error
  }
}

export async function readCalls(scope: Scope, projectId: string) {
  return (await recent(scope)).filter(row => !row.projectId || row.projectId === projectId)
}

async function save(scope: Scope, row: AgentCall) {
  const dir = directory(scope)
  await withLocalControlLock(dir, async () => {
    const calls = [row, ...(await recent(scope)).filter(c => c.id !== row.id)].slice(0, 150)
    const temp = join(dir, randomUUID())
    try {
      await writeFile(temp, JSON.stringify(calls), { flag: 'wx', mode: 0o600 })
      await rename(temp, join(dir, 'calls.json'))
    }
    finally {
      await rm(temp, { force: true })
    }
  }).catch(() => {
    // Never turn a completed remote write into a retry when local diagnostics fail.
    console.warn('[studio] 无法写入本地调用记录')
  })
}

// Explicit metadata only. Never copy request headers, raw arguments, results or stderr.
export async function traceCall<T>(
  scope: Scope,
  meta: { source: AgentSource, command: string, projectId?: string, detail?: string },
  execute: (steps: CallStep[]) => Promise<T>,
): Promise<T> {
  const start = Date.now()
  const row: AgentCall = { ...meta, id: randomUUID(), startedAt: new Date(start).toISOString(), status: 'running' }
  const steps: CallStep[] = []
  await save(scope, row)
  try {
    const result = await execute(steps)
    const info = result as { blocked?: string, candidate?: string, files?: unknown[] }
    row.status = info.blocked ? 'blocked' : 'ok'
    row.detail = [row.detail, info.candidate, info.files && `${info.files.length} 个文件`, info.blocked].filter(Boolean).join(' · ')
    return result
  }
  catch (error) {
    row.status = 'failed'
    row.detail = error instanceof ReleaseError ? error.message : '操作未完成'
    throw error
  }
  finally {
    row.durationMs = Date.now() - start
    row.steps = steps.slice(-100)
    await save(scope, row)
  }
}

// For shell calls show executable, known subcommands, and option names. Drop
// positional data, assignment values, shell pipelines and inline programs.
export function cliLabel(command: string) {
  const clean = command.trim().replace(/^(?:[A-Z_][A-Z_0-9]*=\S+\s+)+/, '')
  const [bin, ...args] = clean.split(/[;&|\n]/, 1)[0]!.trim().split(/\s+/)
  const name = bin?.split('/').pop() ?? ''
  if (!/^[a-z][\w.-]{0,28}$/i.test(name))
    return 'shell'
  const words = [name]
  const allowed = /^(?:--silent|run|exec|studio[\w:-]*|video:[\w-]+|recording:[\w-]+|voiceover:[\w-]+|remotion|ffmpeg|ffprobe|git|gdrive|readonly|mutate|ls|search|status|diff|log|build|test|lint|typecheck|preview|review|trace|render|still|upload|update|download|info|permissions|push|pull|projects|commands|--help)$/
  for (const arg of args) {
    if (!allowed.test(arg))
      break
    words.push(arg)
  }
  return words.join(' ')
}

export function codexCalls(conversation: LocalCodexConversation, projectId: string) {
  const calls: AgentCall[] = []
  for (const run of conversation.runs) {
    for (const activity of run.activities) {
      if (activity.kind !== 'command' && activity.kind !== 'tool')
        continue
      const tool = activity.kind === 'tool'
      const name = [activity.detail, activity.label].filter(v => v && /^[\w.-]{1,100}$/.test(v)).join(' / ')
      const status = activity.status?.toLowerCase()
      const finished = status === 'completed' || status === 'success'
      const failed = status === 'failed' || status === 'declined' || (activity.exitCode != null && activity.exitCode !== 0)
      calls.push({
        id: `${run.id}-${activity.id}`,
        campaignId: conversation.campaignId,
        projectId,
        startedAt: activity.startedAt || run.startedAt,
        durationMs: activity.durationMs,
        command: tool ? name || 'MCP' : cliLabel(activity.label),
        source: tool ? 'MCP' : 'CLI',
        status: failed ? 'failed' : finished ? 'ok' : run.completedAt ? 'interrupted' : 'running',
        detail: activity.exitCode != null ? `Codex · 退出码 ${activity.exitCode}` : 'Codex',
      })
    }
  }
  return calls
}
