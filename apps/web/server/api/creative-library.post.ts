import { createError, defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { resolveCreativeLibrary } from '../utils/creative-library-resolver'
import { creativeSaveSchema } from '../utils/creative-library-schemas'
import { assertStudioSameOrigin, requireStudioUser } from '../utils/studio-auth'
import { readStudioBody } from '../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  if (String(useRuntimeConfig(event).studioReadOnly) === 'true')
    throw createError({ statusCode: 403, statusMessage: 'Studio is read-only' })
  const library = resolveCreativeLibrary(event, user.uid)
  if (!library)
    throw createError({ statusCode: 503, statusMessage: 'Creative library is not configured' })
  return library.save(await readStudioBody(event, creativeSaveSchema))
})
