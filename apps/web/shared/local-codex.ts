export const LOCAL_CODEX_HISTORY_LIMIT = 20
export const LOCAL_CODEX_EVENT_LIMIT = 100

export type LocalCodexRunStatus
  = | 'completed'
    | 'failed'
    | 'interrupted'
    | 'running'
    | 'waiting_for_input'

export interface LocalCodexQuestionOption {
  description: string
  label: string
}

export interface LocalCodexQuestion {
  header: string
  id: string
  isOther: boolean
  isSecret: boolean
  options: LocalCodexQuestionOption[] | null
  question: string
}

export interface LocalCodexPendingRequest {
  command?: string
  driveConfirmation?: boolean
  method: string
  questions?: LocalCodexQuestion[]
  reason?: string
  requestId: number | string
}

export interface LocalCodexActivity {
  startedAt?: string
  durationMs?: number
  exitCode?: number
  detail?: string
  id: string
  kind: 'command' | 'file_change' | 'message' | 'plan' | 'tool' | 'warning'
  label: string
  status?: string
}

export interface LocalCodexDebugEvent {
  method: string
  params: unknown
  receivedAt: string
}

export interface LocalCodexRun {
  activities: LocalCodexActivity[]
  campaignId: string
  completedAt?: string
  debugEvents: LocalCodexDebugEvent[]
  diff?: string
  error?: string
  finalMessage?: string
  id: string
  instruction: string
  pendingRequest?: LocalCodexPendingRequest
  startedAt: string
  status: LocalCodexRunStatus
  threadId: string
  turnId: string
}

export interface LocalCodexConversation {
  campaignId: string
  runs: LocalCodexRun[]
  threadId?: string
  updatedAt: string
}

export interface LocalCodexSnapshot {
  available: boolean
  conversation: LocalCodexConversation
  dirtyFiles: string[]
  enabled: boolean
  reason?: string
  version?: string
}
