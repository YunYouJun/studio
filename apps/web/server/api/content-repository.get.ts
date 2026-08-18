import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { getCampaignWorkspaceStore, getLocalGitWorkspaceStore } from '../utils/campaign-workspace-resolver'
import { requireStudioUser } from '../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  const resolved = getCampaignWorkspaceStore(event)
  const config = useRuntimeConfig(event)
  if (resolved.driver === 'local') {
    const store = await getLocalGitWorkspaceStore(event)
    return {
      branch: store.branch,
      driver: resolved.driver,
      repository: store.repositoryPath,
      sync: await store.getSyncStatus({ fetch: true }),
    }
  }
  return {
    branch: String(config.studioContentBranch || 'main'),
    driver: resolved.driver,
    repository: resolved.driver === 'github' ? String(config.studioContentRepository || '') : 'memory',
    sync: null,
  }
})
