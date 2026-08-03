import process from 'node:process'
import { createError, defineEventHandler, sendRedirect } from 'h3'
import { useRuntimeConfig } from '#imports'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  if (process.env.NODE_ENV === 'production' || String(config.studioDevAuth) !== 'true') {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  await setUserSession(event, {
    loggedInAt: Date.now(),
    user: {
      handle: 'local',
      name: 'Studio Local',
      uid: 'studio-local-user',
    },
  })
  return sendRedirect(event, '/')
})
