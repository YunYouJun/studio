import { defineEventHandler } from 'h3'
import { getPublicationAdapterSnapshot } from '../utils/publication-adapters'
import { requireStudioUser } from '../utils/studio-auth'

export default defineEventHandler(async (event) => {
  await requireStudioUser(event)
  return getPublicationAdapterSnapshot(event)
})
