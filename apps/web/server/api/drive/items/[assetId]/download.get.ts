import { createError, defineEventHandler, getRouterParam, sendRedirect } from 'h3'
import { getStudioDriveConsumer } from '../../../../utils/drive-consumer'
import { requireStudioUser } from '../../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  const user = await requireStudioUser(event)
  const assetId = getRouterParam(event, 'assetId')
  if (!assetId || !/^[a-z0-9][\w.:-]{0,159}$/iu.test(assetId))
    throw createError({ statusCode: 400, statusMessage: 'Drive asset ID is invalid' })
  const capability = await getStudioDriveConsumer(event, user.uid).getDownload(assetId)
  return sendRedirect(event, capability.url, 302)
})
