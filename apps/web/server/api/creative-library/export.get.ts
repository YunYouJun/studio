import { createError, defineEventHandler, setHeader } from 'h3'
import { resolveCreativeLibrary } from '../../utils/creative-library-resolver'
import { requireStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const library = resolveCreativeLibrary(event, user.uid)
  if (!library)
    throw createError({ statusCode: 503, statusMessage: 'Creative library is not configured' })
  const data = await library.exportData()
  setHeader(event, 'Content-Disposition', 'attachment; filename="studio-creative-library.json"')
  setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  return JSON.stringify(data, null, 2)
})
