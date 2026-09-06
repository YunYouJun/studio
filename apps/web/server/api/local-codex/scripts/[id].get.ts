import { createHash } from 'node:crypto'
import { readFile, realpath, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { createError, defineEventHandler, getRouterParam } from 'h3'
import { getLocalGitWorkspaceStore } from '../../../utils/campaign-workspace-resolver'
import { requireLocalCodexAccess } from '../../../utils/local-codex-access'

/** Read-only working-tree preview; never creates control state or approval. */
export default defineEventHandler(async (event) => {
  await requireLocalCodexAccess(event)
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[a-z0-9][a-z0-9-]{0,95}$/u.test(id))
    throw createError({ statusCode: 400, statusMessage: 'Invalid campaign ID' })
  const store = await getLocalGitWorkspaceStore(event)
  const root = await realpath(store.repositoryPath)
  let path: string
  try {
    path = await realpath(join(root, 'campaigns', id, 'script.md'))
  }
  catch {
    throw createError({ statusCode: 404, statusMessage: 'Local script not found' })
  }
  const within = relative(root, path)
  if (within === '..' || within.startsWith(`..${sep}`))
    throw createError({ statusCode: 403, statusMessage: 'Script is outside the content repository' })
  const info = await stat(path)
  if (!info.isFile() || info.size > 1024 * 1024)
    throw createError({ statusCode: 400, statusMessage: 'Invalid script file' })
  const markdown = await readFile(path, 'utf8')
  return {
    artifactRef: `campaigns/${id}/script.md`,
    contentHash: createHash('sha256').update(markdown).digest('hex'),
    kind: 'script' as const,
    label: '本地工作区脚本（未同步草稿）',
    markdown,
    sourceRevision: 0,
  }
})
