import { createError, defineEventHandler, getQuery, getRouterParam, sendRedirect } from 'h3'
import { getStudioDriveConsumer } from '../../../../utils/drive-consumer'
import { requireStudioUser } from '../../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const assetId = getRouterParam(event, 'assetId')
  if (!assetId || !/^[a-z0-9][\w.:-]{0,159}$/iu.test(assetId))
    throw createError({ statusCode: 400, statusMessage: 'Drive asset ID is invalid' })
  const sha256 = getQuery(event).sha256
  if (sha256 !== undefined && (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/iu.test(sha256)))
    throw createError({ statusCode: 400, statusMessage: 'Invalid expected asset hash' })
  const capability = await getStudioDriveConsumer(event, user.uid).getDownload(assetId, sha256 as string | undefined)
  return sendRedirect(event, capability.url, 302)
})
