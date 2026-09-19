import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { resolveCreativeLibrary } from '../utils/creative-library-resolver'
import { requireStudioUser } from '../utils/studio-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const library = resolveCreativeLibrary(event, user.uid)
  if (!library)
    return { configured: false, writable: false, fetchedAt: null, stale: false, message: '飞书创作库尚未启用；原有 Studio 工作台继续可用。请按接入指南配置专用数据表与服务端授权。', projects: [], topics: [] }
  const snapshot = await library.list()
  return { ...snapshot, writable: snapshot.writable && String(useRuntimeConfig(event).studioReadOnly) !== 'true' }
})
