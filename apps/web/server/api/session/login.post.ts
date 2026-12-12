import { defineEventHandler, readBody, sendRedirect, setHeader } from 'h3'
import { startStudioAccountLogin } from '../../utils/studio-account'
import { assertStudioSameOrigin } from '../../utils/studio-auth'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  setHeader(event, 'referrer-policy', 'no-referrer')
  const body = await readBody<{ returnTo?: unknown }>(event)
  return sendRedirect(event, await startStudioAccountLogin(event, body?.returnTo), 303)
})
