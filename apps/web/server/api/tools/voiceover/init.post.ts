import type { VoiceoverProjectDetail } from '../../../../shared/voiceover-workbench'
import { createError, defineEventHandler, readBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import { initVoiceoverStarterProject, LocalVoiceoverError } from '../../../utils/local-voiceover'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<VoiceoverProjectDetail> => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const body = await readBody<{ slug?: string }>(event)
  const slug = typeof body?.slug === 'string' ? body.slug : ''

  try {
    return await initVoiceoverStarterProject(repoRoot, slug)
  }
  catch (error) {
    if (error instanceof LocalVoiceoverError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : '初始化配音项目失败',
    })
  }
})
