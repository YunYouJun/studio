import { defineEventHandler, sendRedirect } from 'h3'
import { endStudioAccountSession } from '../../utils/studio-account'
import { assertStudioSameOrigin } from '../../utils/studio-auth'

export default defineEventHandler((event) => {
  assertStudioSameOrigin(event)
  endStudioAccountSession(event)
  return sendRedirect(event, '/', 303)
})
