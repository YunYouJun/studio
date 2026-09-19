import type { H3Event } from 'h3'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'
import { createCreativeLibrary } from './creative-library'
import { createFeishuCreativeClient } from './feishu-creative-client'

let active: { key: string, library: ReturnType<typeof createCreativeLibrary> } | undefined

export function resolveCreativeLibrary(event: H3Event, userId: string) {
  const runtime = useRuntimeConfig(event)
  if (String(runtime.studioCreativeDriver) !== 'feishu')
    return undefined
  if (!runtime.studioCreativeOwnerUid || userId !== String(runtime.studioCreativeOwnerUid))
    throw createError({ statusCode: 403, statusMessage: 'Creative library is restricted to its configured owner' })
  const config = {
    appId: String(runtime.studioFeishuAppId || ''),
    appSecret: String(runtime.studioFeishuAppSecret || ''),
    appToken: String(runtime.studioFeishuBaseToken || ''),
    projectsTableId: String(runtime.studioFeishuProjectsTableId || ''),
    topicsTableId: String(runtime.studioFeishuTopicsTableId || ''),
  }
  if (Object.values(config).some(value => !value) || config.projectsTableId === config.topicsTableId)
    throw createError({ statusCode: 503, statusMessage: 'Feishu creative library configuration is incomplete' })
  const key = JSON.stringify([userId, config])
  if (active?.key !== key) {
    active = { key, library: createCreativeLibrary(createFeishuCreativeClient(config), { projects: config.projectsTableId, topics: config.topicsTableId }) }
  }
  return active.library
}
