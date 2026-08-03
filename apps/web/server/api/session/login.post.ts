import { createError, defineEventHandler, readBody } from 'h3'
import {
  assertStudioSameOrigin,
  verifyStudioIdentityProof,
} from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  const body = await readBody<unknown>(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid Studio identity proof',
    })
  }

  const candidate = body as Record<string, unknown>
  const user = await verifyStudioIdentityProof(event, {
    accessToken: candidate.accessToken,
    identityAssertion: candidate.identityAssertion,
    nonce: candidate.nonce,
  })

  await setUserSession(event, {
    loggedInAt: Date.now(),
    user,
  })

  return { ok: true, user }
})
