import type { Campaign } from '@yunyoujun/studio-core'
import type { H3Event } from 'h3'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import type {
  LocalCodexActivity,
  LocalCodexConversation,
  LocalCodexDebugEvent,
  LocalCodexPendingRequest,
  LocalCodexRun,
  LocalCodexSnapshot,
} from '../../shared/local-codex'
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { PUBLICATION_CODEX_DEVELOPER_INSTRUCTIONS } from '../../config/publication-codex'
import { LOCAL_CODEX_EVENT_LIMIT, LOCAL_CODEX_HISTORY_LIMIT } from '../../shared/local-codex'
import { codexCalls } from './agent-trace'
import { driveConfirmationSchema } from './local-codex-schemas'
import { buildCampaignTaskPrompt, buildSanitizedCodexEnvironment } from './local-codex-task'
import { localReleaseToken } from './studio-auth'

type JsonRecord = Record<string, unknown>

interface PendingRpc {
  reject: (error: Error) => void
  resolve: (value: JsonRecord) => void
}

interface ConversationRecord {
  conversation: LocalCodexConversation
  ownerUid: string
}

interface CodexProbe {
  available: boolean
  reason?: string
  version?: string
}

interface LocalCodexManagerOptions {
  automationToken: string
  repositoryRoot: string
  storageRoot: string
  studioOrigin: string
}

interface StartTurnInput {
  campaign: Campaign
  instruction: string
  ownerUid: string
  publication?: boolean
}

interface RespondInput {
  answers?: Record<string, string[]>
  decision?: 'accept' | 'cancel' | 'decline'
  requestId: number | string
}

const LOCAL_CODEX_DEVELOPER_INSTRUCTIONS = `You are operating inside YunYouJun Studio for one campaign-scoped task.

Authorization:
- You may inspect and edit files inside the configured Studio repository and run relevant local checks.
- Preserve all existing user changes. Never reset, stash, discard, overwrite, or reorganize unrelated work.
- Do not commit, push, publish, send messages, upload files, approve releases, or perform any external write. The only exception is an explicitly user-authorized studio_drive_apply for this Campaign’s project after studio_drive_preview. Report expiring versions, obtain explicit opt-in for ongoing sync and never infer permission to publish from a sync request.
- Public read-only research is allowed. If an external write or additional authority is needed, stop and ask the user through the available approval or input mechanism.
- Studio and its Campaign APIs own durable workflow state. Re-read current state before any revision-checked write and stop on a conflict.
- Do not advance a Campaign stage merely because this Codex turn completed. Record only real artifacts and verified receipts.

Execution:
- Work from the task goal, concrete deliverables, and objective acceptance criteria; use repository-local Campaign skills when their trigger matches.
- If an approach hits an obstacle within task scope, switch approach and keep going. Stop only for explicit user instructions, an Authorization/policy boundary, or a genuine external dependency.
- If a blocker affects only part of the task, finish the unblocked parts and report exactly what could not be completed and why; never silently substitute a different result.
- When user input conflicts with code, campaign data, or verified evidence, evaluate on the merits: defend evidence-backed reasoning, investigate if unsure, and name and fix the exact mistake if wrong.
- Verify deliverables with the smallest relevant objective checks before finishing (tests, typecheck/lint, receipt/QC commands, or native full-clip audiovisual inspection for media outputs). Report exact deliverables, verification commands and results, and remaining human actions.
- During long runs, post a brief progress update roughly every 60 seconds at a natural break, then continue; skip routine updates when nothing changed.`

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {}
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function trimText(value: string, maximum: number): string {
  return value.length <= maximum ? value : `${value.slice(0, maximum)}\n…`
}

function safeSegment(value: string): string {
  return value.replace(/[^\w.-]/gu, '_').slice(0, 160)
}

function conversationKey(ownerUid: string, campaignId: string): string {
  return `${ownerUid}:${campaignId}`
}

function createEmptyConversation(campaignId: string): LocalCodexConversation {
  return {
    campaignId,
    runs: [],
    updatedAt: new Date().toISOString(),
  }
}

function createActivity(item: JsonRecord): LocalCodexActivity | undefined {
  const type = readString(item.type)
  const id = readString(item.id) || randomUUID()
  const status = readString(item.status) || undefined
  if (type === 'commandExecution') {
    return {
      detail: trimText(readString(item.aggregatedOutput) || readString(item.output), 4000) || undefined,
      id,
      kind: 'command',
      label: readString(item.command) || '运行命令',
      status,
    }
  }
  if (type === 'fileChange') {
    const changes = Array.isArray(item.changes) ? item.changes : []
    const paths = changes.map(change => readString(asRecord(change).path)).filter(Boolean)
    return { detail: paths.join('\n') || undefined, id, kind: 'file_change', label: '修改文件', status }
  }
  if (type === 'mcpToolCall') {
    return {
      detail: readString(item.server) || undefined,
      id,
      kind: 'tool',
      label: readString(item.tool) || '调用工具',
      status,
    }
  }
  if (type === 'plan')
    return { detail: trimText(readString(item.text), 4000) || undefined, id, kind: 'plan', label: '更新计划', status }
  if (type === 'agentMessage')
    return { detail: trimText(readString(item.text), 8000) || undefined, id, kind: 'message', label: 'Codex 回复', status }
  return undefined
}

export class LocalCodexManager {
  private starting = false
  private activeRun?: { key: string, runId: string }
  private child?: ChildProcessWithoutNullStreams
  private conversations = new Map<string, ConversationRecord>()
  private initialized?: Promise<void>
  private loadedThreads = new Set<string>()
  private nextRequestId = 1
  private pendingRpc = new Map<number, PendingRpc>()
  private persistQueues = new Map<string, Promise<void>>()
  private probeResult?: Promise<CodexProbe>
  private probeExpiresAt = 0

  constructor(private readonly options: LocalCodexManagerOptions) {}

  async projectCalls(ownerUid: string, projectId: string, campaignIds: string[]) {
    const calls = await Promise.all(campaignIds.map(async (id) => {
      const loaded = this.conversations.get(conversationKey(ownerUid, id))
      if (loaded)
        return codexCalls(loaded.conversation, projectId)
      const stored = await readFile(this.getFilePath(ownerUid, id), 'utf8').catch(() => '')
      if (!stored)
        return []
      const conversation = JSON.parse(stored) as LocalCodexConversation
      if (conversation.campaignId !== id || !Array.isArray(conversation.runs))
        return []
      return codexCalls(conversation, projectId).map(call => call.status === 'running' ? { ...call, status: 'interrupted' as const } : call)
    }))
    return calls.flat()
  }

  async getSnapshot(ownerUid: string, campaignId: string): Promise<LocalCodexSnapshot> {
    const [record, probe, dirtyFiles] = await Promise.all([
      this.loadConversation(ownerUid, campaignId),
      this.probe(),
      this.readDirtyFiles(),
    ])
    return {
      ...probe,
      conversation: structuredClone(record.conversation),
      dirtyFiles,
      enabled: true,
    }
  }

  async assertAvailable(): Promise<void> {
    if (this.starting || this.activeRun)
      throw createError({ statusCode: 409, statusMessage: '已有 Codex 任务正在执行，请等待完成。' })
    const probe = await this.probe()
    if (!probe.available)
      throw createError({ statusCode: 503, statusMessage: probe.reason ?? 'Codex CLI is unavailable' })
  }

  async startTurn(input: StartTurnInput): Promise<LocalCodexConversation> {
    if (this.starting || this.activeRun)
      throw createError({ statusCode: 409, statusMessage: 'Another local Codex task is already running' })
    this.starting = true
    try {
      return await this.startReservedTurn(input)
    }
    finally {
      this.starting = false
    }
  }

  private async startReservedTurn(input: StartTurnInput): Promise<LocalCodexConversation> {
    if (this.activeRun)
      throw createError({ statusCode: 409, statusMessage: 'Another local Codex task is already running' })

    const probe = await this.probe()
    if (!probe.available)
      throw createError({ statusCode: 503, statusMessage: probe.reason ?? 'Codex CLI is unavailable' })

    await this.ensureInitialized()
    const record = await this.loadConversation(input.ownerUid, input.campaign.id)
    let threadId = input.publication ? undefined : record.conversation.threadId
    const continuation = Boolean(threadId)

    if (threadId && !this.loadedThreads.has(threadId)) {
      try {
        await this.request('thread/resume', { threadId })
        this.loadedThreads.add(threadId)
      }
      catch {
        threadId = undefined
        record.conversation.threadId = undefined
      }
    }

    const approvalPolicy = input.publication
      ? 'never'
      : {
          granular: { sandbox_approval: false, rules: false, skill_approval: false, request_permissions: false, mcp_elicitations: true },
        }
    if (!threadId) {
      const result = await this.request('thread/start', {
        approvalPolicy,
        cwd: this.options.repositoryRoot,
        developerInstructions: input.publication ? PUBLICATION_CODEX_DEVELOPER_INSTRUCTIONS : LOCAL_CODEX_DEVELOPER_INSTRUCTIONS,
        ephemeral: false,
        sandbox: 'workspace-write',
        serviceName: 'yunyoujun_studio',
      })
      threadId = readString(asRecord(result.thread).id)
      if (!threadId)
        throw createError({ statusCode: 502, statusMessage: 'Codex did not return a thread ID' })
      if (!input.publication)
        record.conversation.threadId = threadId
      this.loadedThreads.add(threadId)
    }

    const run: LocalCodexRun = {
      activities: [],
      campaignId: input.campaign.id,
      debugEvents: [],
      id: randomUUID(),
      instruction: input.instruction,
      startedAt: new Date().toISOString(),
      status: 'running',
      threadId,
      turnId: '',
    }
    record.conversation.runs.push(run)
    record.conversation.runs = record.conversation.runs.slice(-LOCAL_CODEX_HISTORY_LIMIT)
    record.conversation.updatedAt = run.startedAt
    this.activeRun = { key: conversationKey(input.ownerUid, input.campaign.id), runId: run.id }
    await this.persist(record)

    try {
      const result = await this.request('turn/start', {
        approvalPolicy,
        cwd: this.options.repositoryRoot,
        input: [{ text: buildCampaignTaskPrompt(input.campaign, input.instruction, continuation), type: 'text' }],
        sandboxPolicy: {
          excludeSlashTmp: false,
          excludeTmpdirEnvVar: false,
          networkAccess: true,
          type: 'workspaceWrite',
          writableRoots: [this.options.repositoryRoot],
        },
        threadId,
      })
      run.turnId = readString(asRecord(result.turn).id)
      await this.persist(record)
      return structuredClone(record.conversation)
    }
    catch (error) {
      run.completedAt = new Date().toISOString()
      run.error = error instanceof Error ? error.message : String(error)
      run.status = 'failed'
      this.activeRun = undefined
      await this.persist(record)
      throw error
    }
  }

  async interrupt(ownerUid: string, campaignId: string): Promise<LocalCodexConversation> {
    const record = await this.loadConversation(ownerUid, campaignId)
    const run = this.getActiveRun(record)
    if (!run || !run.turnId)
      throw createError({ statusCode: 409, statusMessage: 'This Campaign has no active Codex turn' })
    await this.request('turn/interrupt', { threadId: run.threadId, turnId: run.turnId })
    return structuredClone(record.conversation)
  }

  async respond(ownerUid: string, campaignId: string, input: RespondInput): Promise<LocalCodexConversation> {
    const record = await this.loadConversation(ownerUid, campaignId)
    const run = this.getActiveRun(record)
    const pending = run?.pendingRequest
    if (!run || !pending || pending.requestId !== input.requestId)
      throw createError({ statusCode: 409, statusMessage: 'The Codex request is no longer pending' })

    if (pending.method === 'item/tool/requestUserInput') {
      if (!input.answers)
        throw createError({ statusCode: 400, statusMessage: 'Answers are required for this Codex question' })
      const answers = Object.fromEntries(Object.entries(input.answers).map(([id, values]) => [id, { answers: values }]))
      this.respondToServer(pending.requestId, { answers })
    }
    else if (pending.method === 'item/commandExecution/requestApproval' || pending.method === 'item/fileChange/requestApproval') {
      this.respondToServer(pending.requestId, { decision: input.decision ?? 'decline' })
    }
    else if (pending.method === 'mcpServer/elicitation/request') {
      const accepted = pending.driveConfirmation && input.decision === 'accept'
      this.respondToServer(pending.requestId, accepted
        ? { action: 'accept', content: { confirmSync: true } }
        : { action: input.decision === 'cancel' ? 'cancel' : 'decline', content: null })
    }
    else {
      this.respondToServer(pending.requestId, { permissions: {} })
    }

    run.pendingRequest = undefined
    run.status = 'running'
    await this.persist(record)
    return structuredClone(record.conversation)
  }

  async clearHistory(ownerUid: string, campaignId: string): Promise<LocalCodexConversation> {
    const record = await this.loadConversation(ownerUid, campaignId)
    if (this.getActiveRun(record))
      throw createError({ statusCode: 409, statusMessage: 'Stop the active Codex task before clearing history' })
    record.conversation = createEmptyConversation(campaignId)
    await this.persist(record)
    return structuredClone(record.conversation)
  }

  private async probe(): Promise<CodexProbe> {
    if (Date.now() >= this.probeExpiresAt) {
      this.probeResult = undefined
      this.probeExpiresAt = Date.now() + 60_000
    }
    this.probeResult ??= new Promise((resolve) => {
      execFile('codex', ['--version'], { cwd: this.options.repositoryRoot }, (error, stdout) => {
        if (error) {
          resolve({ available: false, reason: '未找到 Codex CLI。请先安装并运行 codex login。' })
          return
        }
        resolve({ available: true, version: stdout.trim() })
      })
    })
    return this.probeResult
  }

  private async readDirtyFiles(): Promise<string[]> {
    return new Promise((resolve) => {
      execFile('git', ['status', '--short'], { cwd: this.options.repositoryRoot }, (error, stdout) => {
        resolve(error ? [] : stdout.split('\n').map(line => line.trim()).filter(Boolean).slice(0, 100))
      })
    })
  }

  private async ensureInitialized(): Promise<void> {
    if (this.child && this.initialized)
      return this.initialized

    this.child = spawn('codex', [
      'app-server',
      '--stdio',
      '-c',
      `mcp_servers.studio_drive.command=${JSON.stringify(process.execPath)}`,
      '-c',
      `mcp_servers.studio_drive.args=${JSON.stringify([join(this.options.repositoryRoot, 'apps/web/scripts/drive-mcp.ts')])}`,
      '-c',
      'mcp_servers.studio_drive.env_vars=["STUDIO_URL","STUDIO_DRIVE_MCP_TOKEN"]',
      '-c',
      'mcp_servers.studio_drive.tool_timeout_sec=1800',
    ], {
      cwd: this.options.repositoryRoot,
      env: { ...buildSanitizedCodexEnvironment(process.env, this.options.studioOrigin, this.options.automationToken), STUDIO_DRIVE_MCP_TOKEN: localReleaseToken() },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    this.loadedThreads.clear()
    const lines = createInterface({ input: this.child.stdout })
    lines.on('line', line => this.handleLine(line))
    this.child.stderr.on('data', (chunk) => {
      const detail = trimText(String(chunk), 4000).trim()
      if (detail)
        this.appendWarning(detail)
    })
    this.child.on('error', error => this.handleChildFailure(error))
    this.child.on('exit', (code, signal) => {
      this.handleChildFailure(new Error(`Codex app-server exited (${signal ?? code ?? 'unknown'})`))
    })

    this.initialized = (async () => {
      await this.request('initialize', {
        capabilities: { experimentalApi: true },
        clientInfo: { name: 'yunyoujun_studio', title: 'YunYouJun Studio', version: '0.1.0' },
      })
      this.send({ method: 'initialized', params: {} })
    })()
    return this.initialized
  }

  private request(method: string, params: unknown): Promise<JsonRecord> {
    const id = this.nextRequestId++
    return new Promise((resolve, reject) => {
      this.pendingRpc.set(id, { reject, resolve })
      try {
        this.send({ id, method, params })
      }
      catch (error) {
        this.pendingRpc.delete(id)
        reject(error)
      }
    })
  }

  private send(message: JsonRecord): void {
    if (!this.child?.stdin.writable)
      throw new Error('Codex app-server is not running')
    this.child.stdin.write(`${JSON.stringify(message)}\n`)
  }

  private respondToServer(id: number | string, result: JsonRecord): void {
    this.send({ id, result })
  }

  private handleLine(line: string): void {
    let message: JsonRecord
    try {
      message = JSON.parse(line) as JsonRecord
    }
    catch {
      this.appendWarning(`无法解析 Codex 事件：${trimText(line, 500)}`)
      return
    }

    if (typeof message.id === 'number' && !message.method) {
      const pending = this.pendingRpc.get(message.id)
      if (!pending)
        return
      this.pendingRpc.delete(message.id)
      const error = asRecord(message.error)
      if (Object.keys(error).length) {
        pending.reject(new Error(readString(error.message) || 'Codex request failed'))
        return
      }
      pending.resolve(asRecord(message.result))
      return
    }

    if (message.method && message.id !== undefined) {
      this.handleServerRequest(message)
      return
    }
    if (message.method)
      this.handleNotification(readString(message.method), asRecord(message.params))
  }

  private handleServerRequest(message: JsonRecord): void {
    const method = readString(message.method)
    const params = asRecord(message.params)
    const threadId = readString(params.threadId)
    const record = this.findByThread(threadId)
    const run = record ? this.getActiveRun(record) : undefined
    if (!record || !run) {
      this.respondToServer(message.id as number | string, method.includes('requestApproval') ? { decision: 'decline' } : { answers: {} })
      return
    }

    const request: LocalCodexPendingRequest = {
      command: readString(params.command) || undefined,
      method,
      reason: readString(params.reason) || undefined,
      requestId: message.id as number | string,
    }
    if (method === 'mcpServer/elicitation/request') {
      const confirmation = driveConfirmationSchema.safeParse(params)
      if (confirmation.success) {
        request.driveConfirmation = true
        request.reason = confirmation.data.message
      }
    }
    else if (Array.isArray(params.questions)) {
      request.questions = params.questions.map((question) => {
        const value = asRecord(question)
        const options = Array.isArray(value.options)
          ? value.options.map(option => ({
              description: readString(asRecord(option).description),
              label: readString(asRecord(option).label),
            }))
          : null
        return {
          header: readString(value.header),
          id: readString(value.id),
          isOther: value.isOther === true,
          isSecret: value.isSecret === true,
          options,
          question: readString(value.question),
        }
      })
    }
    run.pendingRequest = request
    run.status = 'waiting_for_input'
    this.addDebugEvent(run, method, params)
    void this.persist(record)
  }

  private handleNotification(method: string, params: JsonRecord): void {
    const threadId = readString(params.threadId) || readString(asRecord(params.turn).threadId)
    const record = this.findByThread(threadId) ?? this.getActiveRecord()
    const run = record ? this.getActiveRun(record) : undefined
    if (!record || !run)
      return

    this.addDebugEvent(run, method, params)
    if (method === 'turn/started') {
      run.turnId ||= readString(asRecord(params.turn).id)
    }
    else if (method === 'item/started' || method === 'item/completed') {
      const item = asRecord(params.item)
      const activity = createActivity(item)
      if (activity) {
        const index = run.activities.findIndex(existing => existing.id === activity.id)
        if (activity.kind === 'command' || activity.kind === 'tool') {
          const duration = typeof item.durationMs === 'number' ? item.durationMs : undefined
          activity.startedAt = run.activities[index]?.startedAt ?? new Date(Date.now() - (duration ?? 0)).toISOString()
          if (method === 'item/completed') {
            activity.durationMs = duration ?? Math.max(0, Date.now() - Date.parse(activity.startedAt))
            activity.exitCode = typeof item.exitCode === 'number' ? item.exitCode : undefined
            if (asRecord(item.result).isError === true || item.error)
              activity.status = 'failed'
          }
        }
        if (index >= 0)
          run.activities[index] = activity
        else
          run.activities.push(activity)
        run.activities = run.activities.slice(-40)
      }
      if (method === 'item/completed' && readString(item.type) === 'agentMessage' && readString(item.text))
        run.finalMessage = trimText(readString(item.text), 30000)
    }
    else if (method === 'turn/diff/updated') {
      run.diff = trimText(readString(params.diff), 50000)
    }
    else if (method === 'warning' || method === 'configWarning') {
      this.addActivity(run, 'warning', readString(params.message) || 'Codex 警告')
    }
    else if (method === 'error') {
      run.error = readString(asRecord(params.error).message) || 'Codex task failed'
    }
    else if (method === 'turn/completed') {
      const status = readString(asRecord(params.turn).status)
      run.status = status === 'completed' ? 'completed' : status === 'interrupted' ? 'interrupted' : 'failed'
      run.completedAt = new Date().toISOString()
      run.pendingRequest = undefined
      if (run.status === 'failed' && !run.error)
        run.error = readString(asRecord(asRecord(params.turn).error).message) || 'Codex task failed'
      this.activeRun = undefined
    }
    record.conversation.updatedAt = new Date().toISOString()
    void this.persist(record)
  }

  private addDebugEvent(run: LocalCodexRun, method: string, params: unknown): void {
    const event: LocalCodexDebugEvent = { method, params, receivedAt: new Date().toISOString() }
    run.debugEvents.push(event)
    run.debugEvents = run.debugEvents.slice(-LOCAL_CODEX_EVENT_LIMIT)
  }

  private addActivity(run: LocalCodexRun, kind: LocalCodexActivity['kind'], label: string): void {
    run.activities.push({ id: randomUUID(), kind, label })
    run.activities = run.activities.slice(-40)
  }

  private appendWarning(detail: string): void {
    const record = this.getActiveRecord()
    const run = record ? this.getActiveRun(record) : undefined
    if (!record || !run)
      return
    this.addActivity(run, 'warning', detail)
    void this.persist(record)
  }

  private handleChildFailure(error: Error): void {
    for (const pending of this.pendingRpc.values())
      pending.reject(error)
    this.pendingRpc.clear()
    const record = this.getActiveRecord()
    const run = record ? this.getActiveRun(record) : undefined
    if (record && run) {
      run.completedAt = new Date().toISOString()
      run.error = error.message
      run.status = 'failed'
      void this.persist(record)
    }
    this.activeRun = undefined
    this.child = undefined
    this.initialized = undefined
    this.loadedThreads.clear()
  }

  private getActiveRecord(): ConversationRecord | undefined {
    return this.activeRun ? this.conversations.get(this.activeRun.key) : undefined
  }

  private getActiveRun(record: ConversationRecord): LocalCodexRun | undefined {
    const runId = this.activeRun?.key === conversationKey(record.ownerUid, record.conversation.campaignId)
      ? this.activeRun.runId
      : undefined
    if (!runId)
      return undefined
    return record.conversation.runs.find(run => run.id === runId && (run.status === 'running' || run.status === 'waiting_for_input'))
  }

  private findByThread(threadId: string): ConversationRecord | undefined {
    if (!threadId)
      return undefined
    return [...this.conversations.values()].find(record => record.conversation.threadId === threadId)
  }

  private getFilePath(ownerUid: string, campaignId: string): string {
    return join(this.options.storageRoot, safeSegment(ownerUid), `${safeSegment(campaignId)}.json`)
  }

  private async loadConversation(ownerUid: string, campaignId: string): Promise<ConversationRecord> {
    const key = conversationKey(ownerUid, campaignId)
    const existing = this.conversations.get(key)
    if (existing)
      return existing

    let conversation = createEmptyConversation(campaignId)
    try {
      const stored = JSON.parse(await readFile(this.getFilePath(ownerUid, campaignId), 'utf8')) as LocalCodexConversation
      if (stored.campaignId === campaignId && Array.isArray(stored.runs))
        conversation = stored
    }
    catch {}

    let recovered = false
    for (const run of conversation.runs) {
      if (run.status === 'running' || run.status === 'waiting_for_input') {
        run.status = 'interrupted'
        run.completedAt = new Date().toISOString()
        run.error = 'Studio restarted before this turn completed'
        run.pendingRequest = undefined
        recovered = true
      }
    }
    const record = { conversation, ownerUid }
    this.conversations.set(key, record)
    if (recovered)
      await this.persist(record)
    return record
  }

  private async persist(record: ConversationRecord): Promise<void> {
    const path = this.getFilePath(record.ownerUid, record.conversation.campaignId)
    const snapshot = `${JSON.stringify(record.conversation, null, 2)}\n`
    const previous = this.persistQueues.get(path) ?? Promise.resolve()
    const next = previous.catch(() => {}).then(async () => {
      const temporaryPath = `${path}.${process.pid}.${randomUUID()}.tmp`
      await mkdir(dirname(path), { recursive: true })
      await writeFile(temporaryPath, snapshot, { mode: 0o600 })
      await rename(temporaryPath, path)
    })
    this.persistQueues.set(path, next)
    try {
      await next
    }
    finally {
      if (this.persistQueues.get(path) === next)
        this.persistQueues.delete(path)
    }
  }
}

interface LocalCodexGlobal {
  __studioLocalCodexManager?: LocalCodexManager
}

export function getLocalCodexManager(event: H3Event): LocalCodexManager {
  const config = useRuntimeConfig(event)
  const target = globalThis as typeof globalThis & LocalCodexGlobal
  target.__studioLocalCodexManager ??= new LocalCodexManager({
    automationToken: String(config.studioAutomationToken || ''),
    repositoryRoot: String(config.studioRepositoryRoot || ''),
    storageRoot: join(String(config.studioRepositoryRoot || ''), '.studio/codex-tasks'),
    studioOrigin: String(config.studioLocalOrigin || ''),
  })
  return target.__studioLocalCodexManager
}
