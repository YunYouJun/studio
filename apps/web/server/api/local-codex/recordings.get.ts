import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { requireLocalCodexAccess } from '../../utils/local-codex-access'
import { listLocalRecordingExports } from '../../utils/local-recordings'

export default defineEventHandler(async (event) => {
  await requireLocalCodexAccess(event)
  return listLocalRecordingExports(String(useRuntimeConfig(event).studioRepositoryRoot || ''))
})
