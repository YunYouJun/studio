import type { AgentSource, CallStep } from '../../../shared/agent'
import type { ReleaseProject, ReleaseRequest } from '../../../shared/drive-releases'
import type { Drive } from './drive'
import type { Control } from './source'
import type { State } from './sync'
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { mcpActions } from '../../../shared/agent'
import { projectKey } from '../../../shared/drive-releases'
import { traceCall } from '../agent-trace'
import { withLocalControlLock } from '../local-control-lock'
import { createDrive } from './drive'
import { archivedRoot, candidates, check, digest, label, ReleaseError } from './source'
import { apply, preview } from './sync'

interface Context {
  root: string
  owner: string
  controls: Control[]
  drive?: Drive
  source?: AgentSource
}

export function releaseDirectory(root: string, owner: string) {
  return join(root, '.studio/drive-sync', digest(owner))
}

async function load(dir: string, projectId: string): Promise<State> {
  try {
    const data = JSON.parse(await readFile(join(dir, 'state.json'), 'utf8'))
    check(data.projectId === projectId && [1, 3].includes(data.keep) && typeof data.automatic === 'boolean'
      && Array.isArray(data.versions) && Array.isArray(data.cleanup), '本机归档记录损坏')
    return data
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      throw error
    return { projectId, keep: 3, automatic: false, versions: [], cleanup: [] }
  }
}

async function persist(dir: string, state: State) {
  const temp = join(dir, `${randomUUID()}.tmp`)
  try {
    await writeFile(temp, JSON.stringify(state), { mode: 0o600, flag: 'wx' })
    await rename(temp, join(dir, 'state.json'))
  }
  finally {
    await rm(temp, { force: true })
  }
}

export function failureMessage(error: unknown) {
  return error instanceof ReleaseError ? error.message : '无法完成同步，请检查定稿包、SHA256SUMS 与本机归档记录'
}

function managedProjects(controls: Control[]) {
  return [...new Set(controls.map(c => c.projectId).filter((id): id is string => projectKey.safeParse(id).success))]
}

async function findPacks(ctx: Context, states: State[]) {
  const pending = new Map<string, string>()
  for (const state of states) {
    if (state.pending)
      pending.set(state.projectId, state.pending.candidate)
  }
  return candidates(ctx.root, ctx.controls, pending)
}

function driveFor(ctx: Context, steps: CallStep[]) {
  return ctx.drive ?? createDrive(undefined, { steps, archivedRoot: () => archivedRoot(ctx.root, ctx.controls) })
}

export async function runRelease(ctx: Context, request: ReleaseRequest) {
  const projectId = 'projectId' in request ? request.projectId : undefined
  if (!ctx.source || (request.action === 'list' && ctx.source === 'UI'))
    return executeRelease(ctx, request, [])
  if (projectId)
    check(managedProjects(ctx.controls).includes(projectId), '未找到本机项目')
  const command = ctx.source === 'MCP' ? mcpActions[request.action] : `Drive · ${request.action}`
  const detail = 'keep' in request ? `保留 ${request.keep} 版 · 自动同步${request.automatic ? '开' : '关'}` : undefined
  return traceCall(ctx, { source: ctx.source, command, projectId, detail }, steps => executeRelease(ctx, request, steps))
}

async function executeRelease(ctx: Context, request: ReleaseRequest, steps: CallStep[]) {
  const base = releaseDirectory(ctx.root, ctx.owner)
  const ids = managedProjects(ctx.controls)
  if (request.action === 'list') {
    const states = await Promise.all(ids.map(id => load(join(base, id), id)))
    const found = await findPacks(ctx, states)
    const projects: ReleaseProject[] = []
    for (const state of states) {
      const { projectId } = state
      const item = found.get(projectId)
      if (!item && !state.folderId)
        continue
      projects.push({
        projectId,
        title: item?.title ?? projectId,
        folderUrl: state.folderId && state.manifest ? `https://drive.google.com/drive/folders/${encodeURIComponent(state.folderId)}` : undefined,
        candidate: item && label(item),
        synced: state.versions.map(label),
        keep: state.keep,
        automatic: state.automatic,
        cleanupPending: state.cleanup.length,
        lastSyncedAt: state.lastSyncedAt,
        lastError: state.pending ? `上次同步中断，请先补完 ${state.pending.candidate}。${state.lastError ?? ''}` : state.lastError,
      })
    }
    return { projects }
  }
  const { projectId } = request
  check(ids.includes(projectId), '未找到本机项目')
  const dir = join(base, projectId)
  const drive = driveFor(ctx, steps)
  if (request.action === 'pause') {
    return withLocalControlLock(dir, async () => {
      const state = await load(dir, projectId)
      state.automatic = false
      await persist(dir, state)
      return { projectId, automatic: false }
    })
  }
  const policy = { projectId, keep: request.keep, automatic: request.automatic }
  async function target(state: State) {
    const item = (await findPacks(ctx, [state])).get(projectId)
    check(item, state.pending ? `请先恢复 ${state.pending.candidate} 再重试` : '未找到带版本号的本地定稿包')
    return item
  }
  if (request.action === 'preview') {
    const state = await load(dir, projectId)
    return preview(await target(state), policy, state, drive)
  }
  return withLocalControlLock(dir, async () => {
    const state = await load(dir, projectId)
    return apply(await target(state), policy, state, drive, data => persist(dir, data), request.planId)
  })
}

// Only run a stored, project-specific opt-in. Never use an unauthenticated HTTP request as a trigger.
export async function syncAutomatic(ctx: Context) {
  const base = releaseDirectory(ctx.root, ctx.owner)
  const states = await Promise.all(managedProjects(ctx.controls).map(id => load(join(base, id), id)))
  const enabled = states.filter(state => state.automatic)
  if (!enabled.length)
    return
  const found = await findPacks(ctx, enabled)
  for (const state of enabled) {
    const { projectId } = state
    const dir = join(base, projectId)
    const item = found.get(projectId)
    if (!item || (!state.pending && !state.cleanup.length && state.versions[0] && label(state.versions[0]) === label(item)))
      continue
    try {
      await withLocalControlLock(dir, async () => {
        const fresh = await load(dir, projectId)
        if (!fresh.automatic || state.pending?.fingerprint !== fresh.pending?.fingerprint || state.versions[0]?.fingerprint !== fresh.versions[0]?.fingerprint)
          return
        const policy = { projectId, automatic: true, keep: fresh.keep }
        try {
          await traceCall(ctx, { source: 'AUTO', command: 'Drive · 自动同步', projectId }, async (steps) => {
            const drive = driveFor(ctx, steps)
            const plan = await preview(item, policy, fresh, drive)
            check(plan.planId, plan.blocked ?? '请重新预演')
            return apply(item, policy, fresh, drive, data => persist(dir, data), plan.planId)
          })
        }
        catch (error) {
          const latest = await load(dir, projectId)
          latest.lastError = failureMessage(error)
          await persist(dir, latest)
        }
      }, { timeoutMs: 500 })
    }
    catch {
      // Busy project. Leave other projects independent and retry on the next tick.
    }
  }
}
