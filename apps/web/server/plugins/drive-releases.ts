import { existsSync } from 'node:fs'
import { defineNitroPlugin, useRuntimeConfig } from 'nitropack/runtime'
import { resolveStudioLocalUser } from '../../shared/local-user'
import { releaseDirectory, syncAutomatic } from '../utils/drive-releases/service'
import { createMemoryControlRepository } from '../utils/studio-repository'

export default defineNitroPlugin((nitro) => {
  const config = useRuntimeConfig()
  const root = String(config.studioRepositoryRoot || '')
  if (!root || String(config.studioReadOnly) === 'true' || config.studioStorageDriver !== 'local')
    return
  const local = resolveStudioLocalUser(config.public.studioUserId).uid
  const owners = new Set([local, String(config.studioAutomationUserId || '').trim() || local])
  const store = createMemoryControlRepository(String(config.studioLocalControlDir))
  let running = false
  const timer = setInterval(async () => {
    if (running)
      return
    running = true
    try {
      for (const owner of owners) {
        if (existsSync(releaseDirectory(root, owner))) {
          const controls = await store.listCampaignControls(owner)
          await syncAutomatic({ root, owner, controls })
        }
      }
    }
    catch {
      console.warn('[studio] 无法检查 Google Drive 自动同步配置')
    }
    finally {
      running = false
    }
  }, 120_000)
  timer.unref()
  nitro.hooks.hook('close', () => {
    clearInterval(timer)
  })
})
