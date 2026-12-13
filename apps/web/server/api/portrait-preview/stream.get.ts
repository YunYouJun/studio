import { createError, defineEventHandler, getQuery } from 'h3'
import { useRuntimeConfig } from '#imports'
import { streamLocalMedia } from '../../utils/local-media-stream'
import { PortraitPreviewMediaError, resolvePortraitPreviewMediaPath } from '../../utils/portrait-preview-media'
import { requireStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  const repoRoot = String(useRuntimeConfig(event).studioRepositoryRoot || '')
  const query = getQuery(event)
  const requested = typeof query.path === 'string' ? query.path : ''

  let filePath: string
  try {
    filePath = await resolvePortraitPreviewMediaPath(repoRoot, requested)
  }
  catch (error) {
    if (error instanceof PortraitPreviewMediaError && error.code === 'not-found')
      throw createError({ statusCode: 404, statusMessage: 'Portrait preview media not found' })
    throw createError({ statusCode: 403, statusMessage: 'Portrait preview media path is not allowed' })
  }

  return streamLocalMedia(event, filePath)
})
