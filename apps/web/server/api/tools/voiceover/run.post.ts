import type { VoiceoverRunRequest, VoiceoverRunResult } from '../../../../shared/voiceover-workbench'
import { createError, defineEventHandler, readBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import { LocalVoiceoverError, runVoiceoverCli } from '../../../utils/local-voiceover'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<VoiceoverRunResult> => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const body = await readBody<Partial<VoiceoverRunRequest>>(event)

  if (!body || typeof body.specPath !== 'string' || !body.specPath.trim())
    throw createError({ statusCode: 400, message: '请指定配音脚本路径' })
  if (body.command !== 'validate' && body.command !== 'check' && body.command !== 'build')
    throw createError({ statusCode: 400, message: '仅支持 validate / check / build 命令' })

  if (body.onlyIds !== undefined && (!Array.isArray(body.onlyIds) || !body.onlyIds.length || body.onlyIds.some(id => typeof id !== 'string')))
    throw createError({ statusCode: 400, message: '无效的片段列表' })

  try {
    return await runVoiceoverCli(repoRoot, {
      autoHeal: body.autoHeal,
      backend: body.backend,
      command: body.command,
      onlyIds: body.onlyIds,
      specPath: body.specPath,
    })
  }
  catch (error) {
    if (error instanceof LocalVoiceoverError)
      throw createError({ statusCode: error.statusCode, message: error.message })
    throw createError({
      statusCode: 500,
      message: error instanceof Error ? error.message : '执行配音命令失败',
    })
  }
})
