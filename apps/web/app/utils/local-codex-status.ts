import type { LocalCodexRunStatus } from '../../shared/local-codex'

export function getLocalCodexStatus(input: { available?: boolean, blocked?: string, error?: string, starting?: boolean, status?: LocalCodexRunStatus, monitorOnly?: boolean }) {
  if (input.starting)
    return { label: '正在启动', detail: '正在校验批准内容并创建发布任务。', tone: 'warning' as const }
  if (input.error)
    return { label: '未能启动', detail: input.error, tone: 'warning' as const }
  if (input.blocked)
    return { label: '未启动 · 等待前置平台', detail: input.blocked, tone: 'warning' as const }
  if (input.status === 'running')
    return { label: '执行中', detail: input.monitorOnly ? 'Codex 正在核对原生草稿并执行本次发布。' : 'Codex 正在执行当前任务。', tone: 'warning' as const }
  if (input.status === 'waiting_for_input')
    return { label: '需要你处理', detail: '请查看下方问题或授权请求。', tone: 'warning' as const }
  if (input.status === 'failed' || input.status === 'interrupted')
    return { label: input.status === 'failed' ? '执行失败' : '已停止', detail: '请查看任务结果；重试投稿前先核对平台是否已收到。', tone: 'warning' as const }
  if (input.status === 'completed')
    return { label: '任务已结束', detail: input.monitorOnly ? '任务结束不等于发布成功，请以核验后的作品链接为准。' : '请查看下方执行结果。', tone: 'muted' as const }
  if (input.available === undefined)
    return { label: '正在检查', detail: '检查本地 Codex 是否可用，尚未启动任务。', tone: 'muted' as const }
  if (!input.available)
    return { label: '执行器不可用', detail: '请检查本地 Codex 安装与登录状态。', tone: 'warning' as const }
  return { label: '尚未启动', detail: input.monitorOnly ? '已检测到本地 Codex；点击“发布到平台”后才会执行。' : '已检测到本地 Codex，等待提交任务。', tone: 'muted' as const }
}
