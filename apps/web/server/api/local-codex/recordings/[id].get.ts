import { defineEventHandler, getRouterParam } from 'h3'
import { useRuntimeConfig } from '#imports'
import { requireLocalCodexAccess } from '../../../utils/local-codex-access'
import { readLocalRecordingExport } from '../../../utils/local-recordings'

export default defineEventHandler(async (event) => {
  await requireLocalCodexAccess(event)
  return readLocalRecordingExport(String(useRuntimeConfig(event).studioRepositoryRoot || ''), getRouterParam(event, 'id') ?? '')
})
