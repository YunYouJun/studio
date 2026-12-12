import type { VoiceoverProjectsResponse } from '../../../../shared/voiceover-workbench'
import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { discoverVoiceoverProjects } from '../../../utils/local-voiceover'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<VoiceoverProjectsResponse> => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  return await discoverVoiceoverProjects(repoRoot)
})
