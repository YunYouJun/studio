import { createError, defineEventHandler, getRouterParam } from 'h3'
import { getStudioDriveConsumer, requireStudioDriveIdempotencyKey } from '../../../../utils/drive-consumer'
import { assertStudioSameOrigin, requireStudioUser } from '../../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const uploadId = getRouterParam(event, 'uploadId')
  if (!uploadId || !/^[a-z0-9][\w.-]{0,159}$/iu.test(uploadId))
    throw createError({ statusCode: 400, statusMessage: 'Drive upload ID is invalid' })
  return getStudioDriveConsumer(event, user.uid).completeUpload(
    uploadId,
    requireStudioDriveIdempotencyKey(event),
  )
})
