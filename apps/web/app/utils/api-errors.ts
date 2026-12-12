export function getApiErrorMessage(error: unknown): string {
  const root = record(error)
  const payload = record(root.data)
  const details = record(payload.data)
  const status = payload.statusCode ?? root.statusCode ?? root.status
  let message: string | undefined
  if (details.origin === 'drive' && details.upstreamStatus === 401)
    message = 'Drive 服务凭据校验失败，请修复 Studio 的存储服务配置后重试。'
  else if (details.origin === 'drive' && details.upstreamStatus === 403)
    message = 'Drive 未授予当前用户或空间上传权限，请检查服务授权与空间映射。'
  else if (details.code === 'QUOTA_EXCEEDED')
    message = 'Drive 空间不足，请释放空间或调整配额后重试。'
  else if (details.origin === 'drive' && details.code === 'INVALID_STATE')
    message = 'Drive 暂时无法完成此文件的校验，请检查大文件校验服务。'
  else if (status === 401)
    message = 'Studio 登录已过期，请重新登录后继续。'
  else if (typeof payload.statusMessage === 'string' && payload.statusMessage !== 'Server Error')
    message = payload.statusMessage
  else if (typeof payload.message === 'string')
    message = payload.message
  if (message) {
    const requestId = typeof details.requestId === 'string' && /^[\w.:-]{1,160}$/u.test(details.requestId) && details.requestId !== 'request-unavailable'
      ? `（请求编号：${details.requestId}）`
      : ''
    return `${message}${requestId}`
  }
  if (error instanceof Error && error.message)
    return error.message
  return '操作未完成，请检查输入后重试。'
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
