import type { SyncRunRequest, SyncRunResult } from '../../../../shared/local-tools'
import { createError, defineEventHandler, readBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalSyncError, runLocalSync } from '../../../utils/local-sync'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<SyncRunResult> => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const body = await readBody<Partial<SyncRunRequest>>(event)
  const command = body?.command
  if (command !== 'push' && command !== 'pull')
    throw createError({ statusCode: 400, message: '仅支持 push 或 pull 同步操作' })

  try {
    return await runLocalSync(repoRoot, {
      command,
      dryRun: body?.dryRun !== false,
      targets: body?.targets,
    })
  }
  catch (error) {
    if (error instanceof LocalSyncError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : '同步操作失败',
    })
  }
})
