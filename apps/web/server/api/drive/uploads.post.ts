import { defineEventHandler } from 'h3'
import { getStudioDriveConsumer, requireStudioDriveIdempotencyKey } from '../../utils/drive-consumer'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import { studioDriveUploadRequestSchema } from '../../utils/studio-schemas'
import { readStudioBody } from '../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const user = await requireStudioUser(event)
  const input = await readStudioBody(event, studioDriveUploadRequestSchema)
  return getStudioDriveConsumer(event, user.uid).createUpload(
    input,
    requireStudioDriveIdempotencyKey(event),
  )
})
