import { createError, defineEventHandler, getHeader, readBody } from 'h3'
import { useRuntimeConfig } from '#imports'
import { releaseRequest } from '../../../../shared/drive-releases'
import { failureMessage, runRelease } from '../../../utils/drive-releases/service'
import { ReleaseError } from '../../../utils/drive-releases/source'
import { requireReleaseUser } from '../../../utils/studio-auth'
import { createMemoryControlRepository } from '../../../utils/studio-repository'

export default defineEventHandler(async (event) => {
  const user = await requireReleaseUser(event)
  const req = releaseRequest.safeParse(await readBody(event))
  if (!req.success)
    throw createError({ statusCode: 400, message: '成片同步参数无效' })
  const config = useRuntimeConfig(event)
  const root = String(config.studioRepositoryRoot || '')
  if (config.studioStorageDriver !== 'local' || !root)
    throw createError({ statusCode: 409, message: '成片同步仅在本地 Studio 可用' })
  const repository = createMemoryControlRepository(String(config.studioLocalControlDir || ''))
  const controls = await repository.listCampaignControls(user.uid)
  try {
    const source = getHeader(event, 'authorization') ? getHeader(event, 'x-studio-client') === 'MCP' ? 'MCP' : 'API' : 'UI'
    return await runRelease({ root, owner: user.uid, controls, source }, req.data)
  }
  catch (error) {
    throw createError({ statusCode: error instanceof ReleaseError ? 409 : 500, message: failureMessage(error) })
  }
})
