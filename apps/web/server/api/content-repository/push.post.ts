import { defineEventHandler } from 'h3'
import { getLocalGitWorkspaceStore } from '../../utils/campaign-workspace-resolver'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  return { status: await (await getLocalGitWorkspaceStore(event)).push() }
})
