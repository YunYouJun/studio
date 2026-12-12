import type { PortraitMediaItem } from '../../../shared/portrait-preview'
import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { discoverPortraitPreviewMedia } from '../../utils/portrait-preview-media'
import { requireStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(async (event): Promise<PortraitMediaItem[]> => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  return await discoverPortraitPreviewMedia(repoRoot)
})
