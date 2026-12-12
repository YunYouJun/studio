import type { VoiceoverProjectDetail } from '../../../../shared/voiceover-workbench'
import { createError, defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'
import { loadVoiceoverProjectDetail, LocalVoiceoverError, voiceoverBackend } from '../../../utils/local-voiceover'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<VoiceoverProjectDetail> => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const query = getQuery(event)
  const spec = typeof query.spec === 'string' ? query.spec : ''

  try {
    return await loadVoiceoverProjectDetail(repoRoot, spec, voiceoverBackend(query.backend))
  }
  catch (error) {
    if (error instanceof LocalVoiceoverError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : '读取配音项目失败',
    })
  }
})
