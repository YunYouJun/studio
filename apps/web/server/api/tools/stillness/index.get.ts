import type { StillnessWorkspaceSnapshot } from '../../../../shared/local-tools'
import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { listStillnessReports } from '../../../utils/local-stillness'
import { discoverPortraitPreviewMedia } from '../../../utils/portrait-preview-media'
import { requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<StillnessWorkspaceSnapshot> => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const [media, reports] = await Promise.all([
    discoverPortraitPreviewMedia(repoRoot),
    listStillnessReports(repoRoot),
  ])
  return {
    reports,
    videos: media.filter(item => item.kind === 'video'),
  }
})
