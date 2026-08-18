import { defineEventHandler } from 'h3'
import { getLocalGitWorkspaceStore } from '../../utils/campaign-workspace-resolver'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import { getStudioRepository } from '../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const pull = await (await getLocalGitWorkspaceStore(event)).pullSafely()
  const reconcile = pull.action === 'fast_forwarded' || pull.action === 'up_to_date'
    ? await getStudioRepository(event).repository.reconcileCampaignContents(user.uid)
    : undefined
  return { ...pull, ...(reconcile ? { reconcile } : {}) }
})
