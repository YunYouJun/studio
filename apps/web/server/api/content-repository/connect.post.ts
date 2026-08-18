import { composeCampaign, createCampaignControlRecord } from '@yunyoujun/studio-core'
import { createError, defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { getCampaignWorkspaceStore } from '../../utils/campaign-workspace-resolver'
import { connectLocalWorkspaceRepository } from '../../utils/local-workspace-connection'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import { getStudioRepository } from '../../utils/studio-repository'
import { connectLocalContentRepositorySchema } from '../../utils/studio-schemas'
import { readStudioBody } from '../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  if (getCampaignWorkspaceStore(event).driver !== 'local')
    throw createError({ statusCode: 400, statusMessage: 'Local Git connection is available only in local Studio mode' })
  const input = await readStudioBody(event, connectLocalContentRepositorySchema)
  const config = useRuntimeConfig(event)
  const currentCampaigns = await getStudioRepository(event).repository.listCampaigns(user.uid)
  const store = await connectLocalWorkspaceRepository(
    String(config.studioContentConnectionStatePath || ''),
    input.repositoryPath,
    String(config.studioContentBranch || 'main'),
    async (candidate) => {
      for (const campaign of currentCampaigns) {
        const revision = await candidate.readHead(user.uid, campaign.id)
        composeCampaign(createCampaignControlRecord(campaign, revision.contentRef), revision.workspace)
      }
    },
  )
  const reconcile = await getStudioRepository(event).repository.reconcileCampaignContents(user.uid)
  return {
    branch: store.branch,
    driver: 'local' as const,
    repository: store.repositoryPath,
    reconcile,
    sync: await store.getSyncStatus({ fetch: true }),
  }
})
