import process from 'node:process'
import { createError, defineEventHandler, getQuery, getRequestURL, sendRedirect } from 'h3'
import { useRuntimeConfig } from '#imports'
import { resolveLoginRedirect } from '../../../config/login-redirect'
import { isStudioLoopbackOrigin } from '../../../config/studio-runtime'
import { isStudioAllowedUser, parseStudioAllowedUserIds } from '../../utils/studio-allowlist'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  if (
    process.env.NODE_ENV === 'production'
    || String(config.studioDevAuth) !== 'true'
    || !isStudioLoopbackOrigin(getRequestURL(event).origin)
  ) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  const configuredUserId = String(config.studioDevUserId || '').trim()
  const userId = configuredUserId || 'studio-local-user'
  if (configuredUserId) {
    const allowedUserIds = parseStudioAllowedUserIds(String(config.studioAllowedUserIds || ''))
    if (!isStudioAllowedUser(configuredUserId, allowedUserIds)) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Configured Studio development user is not allowlisted',
      })
    }
  }

  await setUserSession(event, {
    loggedInAt: Date.now(),
    user: {
      handle: 'local',
      name: 'Studio Local',
      uid: userId,
    },
  })
  return sendRedirect(event, resolveLoginRedirect(getQuery(event).redirect))
})
