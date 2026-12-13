import type { ReleaseRequest } from '../shared/drive-releases.ts'
import process from 'node:process'
import { isStudioLoopbackOrigin } from '../config/studio-runtime.ts'
import { projectKey } from '../shared/drive-releases.ts'

type Query = { action: 'projects' } | { action: 'review' | 'trace', projectId: string }
export async function studioRequest(source: 'MCP' | 'CLI', body: ReleaseRequest | Query) {
  const base = process.env.STUDIO_URL || 'http://localhost:3000'
  const token = process.env.STUDIO_DRIVE_MCP_TOKEN || process.env.STUDIO_AUTOMATION_TOKEN
  const get = ['projects', 'review', 'trace'].includes(body.action)
  const requiresToken = !get || !!token || source === 'MCP'
  if ((requiresToken && (!token || token.length < 32)) || !isStudioLoopbackOrigin(base) || !/^https?:\/\//.test(base))
    throw new Error('请配置本机 STUDIO_URL 与 Studio 服务端相同的 STUDIO_AUTOMATION_TOKEN')
  const url = new URL(get ? `/api/agent/${body.action}` : '/api/tools/sync/releases', base)
  if (get && 'projectId' in body)
    url.searchParams.set('projectId', projectKey.parse(body.projectId))
  const res = await fetch(url, {
    method: get ? 'GET' : 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'X-Studio-Client': source, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: get ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(1_800_000),
  })
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw new Error('Studio 服务尚未就绪或地址不正确，请检查 STUDIO_URL 并在启动完成后重试')
  const data = await res.json() as Record<string, unknown>
  if (!res.ok)
    throw new Error(typeof data.message === 'string' ? data.message : `Studio 请求失败（${res.status}）`)
  return data
}
