import type { StillnessReportSummary, StillnessRunRequest } from '../../../../shared/local-tools'
import { createError, defineEventHandler, readBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalStillnessError, runLocalStillness } from '../../../utils/local-stillness'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<StillnessReportSummary> => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const body = await readBody<Partial<StillnessRunRequest>>(event)
  const videoPath = typeof body?.videoPath === 'string' ? body.videoPath : ''
  if (!videoPath.trim())
    throw createError({ statusCode: 400, message: '请选择要体检的视频文件' })

  try {
    return await runLocalStillness(repoRoot, {
      cut: typeof body?.cut === 'string' ? body.cut : undefined,
      reading: typeof body?.reading === 'string' ? body.reading : undefined,
      videoPath,
    })
  }
  catch (error) {
    if (error instanceof LocalStillnessError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : '运动体检执行失败',
    })
  }
})
