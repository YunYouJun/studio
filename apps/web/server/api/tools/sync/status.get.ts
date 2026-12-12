import type { SyncRunResult } from '../../../../shared/local-tools'
import { createError, defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalSyncError, runLocalSync } from '../../../utils/local-sync'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<SyncRunResult> => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const query = getQuery(event)
  const only = typeof query.only === 'string' ? query.only : undefined

  try {
    return await runLocalSync(repoRoot, { command: 'status', targets: only })
  }
  catch (error) {
    if (error instanceof LocalSyncError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : '同步状态检查失败',
    })
  }
})
