import { createError, defineEventHandler } from 'h3'
import { assertStudioSameOrigin, requireStudioUser } from '../../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  throw createError({
    statusCode: 410,
    statusMessage: 'Publication TTL approvals were replaced by persistent archive approval and 30-minute execution leases',
  })
})
