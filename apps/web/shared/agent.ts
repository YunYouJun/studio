import { STUDIO_TOOLS } from './studio-tools.ts'

export type AgentSource = 'MCP' | 'CLI' | 'UI' | 'AUTO' | 'API'
export interface CallStep {
  command: string
  durationMs: number
  ok: boolean
}
export interface AgentCall {
  id: string
  source: AgentSource
  projectId?: string
  campaignId?: string
  startedAt: string
  durationMs?: number
  command: string
  status: 'running' | 'ok' | 'blocked' | 'failed' | 'interrupted'
  detail?: string
  steps?: CallStep[]
}
export interface ReviewVideo {
  id: string
  url: string
  sha256: string
  bytes: number
  short: boolean
  width?: number
  height?: number
  seconds?: number
  fps?: number
}
export interface AgentReview {
  projectId: string
  campaignId: string
  title: string
  version: string
  videos: ReviewVideo[]
}
export interface AgentProject {
  projectId: string
  title: string
  campaignId: string
  version?: string
}
export interface AgentCommand {
  type: 'MCP' | 'CLI'
  command: string
  description: string
  write?: boolean
}
export const mcpActions = {
  list: 'studio_drive_list',
  preview: 'studio_drive_preview',
  apply: 'studio_drive_apply',
  pause: 'studio_drive_pause',
  commands: 'studio_commands',
  projects: 'studio_projects',
  review: 'studio_review',
  trace: 'studio_trace',
} as const

export const agentCommands: AgentCommand[] = [
  { type: 'MCP', command: mcpActions.commands, description: '查询 Studio 提供的命令和工具' },
  { type: 'MCP', command: mcpActions.projects, description: '列出可查轨迹的项目及最新定稿' },
  { type: 'MCP', command: mcpActions.review, description: '读取指定项目的最新定稿、画幅、校验值和审片地址' },
  { type: 'MCP', command: mcpActions.trace, description: '读取指定项目近期的调用记录' },
  { type: 'MCP', command: mcpActions.list, description: '列出可同步的项目与各自保留策略' },
  { type: 'MCP', command: mcpActions.preview, description: '预演 Drive 变更和将过期的版本' },
  { type: 'MCP', command: mcpActions.apply, description: '确认预演后同步成片、设置自动同步并处理过期文件', write: true },
  { type: 'MCP', command: mcpActions.pause, description: '暂停指定项目的自动同步', write: true },
  { type: 'CLI', command: 'pnpm --silent studio:agent projects', description: '列出项目及最新定稿' },
  { type: 'CLI', command: 'pnpm --silent studio:agent review <projectId>', description: '校验定稿，返回审片地址和视频元数据' },
  { type: 'CLI', command: 'pnpm --silent studio:agent trace <projectId>', description: '查询近期调用、结果与耗时' },
  { type: 'CLI', command: 'pnpm --silent studio:agent commands', description: '列出命令和 MCP 工具' },
  { type: 'CLI', command: 'pnpm --silent studio:mcp', description: '启动 Studio MCP 标准输入输出服务' },
  ...STUDIO_TOOLS.flatMap(t => t.command ? [{ type: 'CLI' as const, command: t.command, description: t.title }] : []),
]
