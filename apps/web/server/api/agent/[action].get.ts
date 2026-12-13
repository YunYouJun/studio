import type { AgentSource } from '../../../shared/agent'
import { createError, defineEventHandler, getHeader, getQuery, getRequestURL, getRouterParam, setResponseHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { mcpActions } from '../../../shared/agent'
import { projectKey } from '../../../shared/drive-releases'
import { agentProjects, reviewPack } from '../../utils/agent-review'
import { readCalls, traceCall } from '../../utils/agent-trace'
import { failureMessage } from '../../utils/drive-releases/service'
import { ReleaseError } from '../../utils/drive-releases/source'
import { getLocalCodexManager } from '../../utils/local-codex-manager'
import { streamLocalMedia } from '../../utils/local-media-stream'
import { requireReleaseUser, requireStudioUser } from '../../utils/studio-auth'
import { createMemoryControlRepository } from '../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const action = getRouterParam(event, 'action')
  const config = useRuntimeConfig(event)
  const root = String(config.studioRepositoryRoot || '')
  if (config.studioStorageDriver !== 'local' || !root || !action || !['projects', 'review', 'trace', 'video'].includes(action))
    throw createError({ statusCode: 404, message: '仅可访问本机 Studio 审片台' })
  const auth = getHeader(event, 'authorization')
  const user = auth && action !== 'video' ? await requireReleaseUser(event) : await requireStudioUser(event)
  const client = getHeader(event, 'x-studio-client')
  const source: AgentSource = auth && client === 'MCP' ? 'MCP' : client === 'CLI' ? 'CLI' : 'UI'
  const repository = createMemoryControlRepository(String(config.studioLocalControlDir || ''))
  const controls = await repository.listCampaignControls(user.uid)
  const scope = { root, owner: user.uid }
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (action === 'projects') {
    const list = async () => ({ projects: await agentProjects(root, controls) })
    return source === 'UI' ? list() : traceCall(scope, { source, command: source === 'MCP' ? mcpActions.projects : 'pnpm studio:agent projects' }, list)
  }
  const { projectId, asset, sha256 } = getQuery(event)
  if (typeof projectId !== 'string' || !projectKey.safeParse(projectId).success || !controls.some(c => c.projectId === projectId))
    throw createError({ statusCode: 404, message: '未找到本机项目' })

  if (action === 'trace') {
    const ids = controls.filter(c => c.projectId === projectId).map(c => c.id)
    const history = String(config.studioLocalCodex) === 'true' ? await getLocalCodexManager(event).projectCalls(user.uid, projectId, ids) : []
    const calls = [...await readCalls(scope, projectId), ...history]
    return { calls: calls.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 100) }
  }
  if (action === 'video' && (typeof asset !== 'string' || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)))
    throw createError({ statusCode: 400, message: '视频标识无效' })
  try {
    if (action === 'video') {
      const pack = await reviewPack(root, controls, projectId)
      return streamLocalMedia(event, pack.videoPath(String(asset), String(sha256)))
    }
    const review = async () => {
      const { review } = await reviewPack(root, controls, projectId)
      const url = new URL('/review', getRequestURL(event))
      url.searchParams.set('project', projectId)
      return { ...review, reviewUrl: url.href }
    }
    if (source === 'UI')
      return await review()
    const command = source === 'MCP' ? mcpActions.review : `pnpm studio:agent review ${projectId}`
    return await traceCall(scope, { projectId, source, command }, review)
  }
  catch (error) {
    throw createError({ statusCode: error instanceof ReleaseError ? 409 : 500, message: failureMessage(error) })
  }
})
