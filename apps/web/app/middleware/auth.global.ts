import {
  defineNuxtRouteMiddleware,
  navigateTo,
  useUserSession,
} from '#imports'

import { resolveLoginRedirect } from '../../config/login-redirect'

export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()

  if (to.path === '/login') {
    if (loggedIn.value)
      return navigateTo(resolveLoginRedirect(to.query.redirect))
    return
  }

  if (!loggedIn.value) {
    return navigateTo({
      path: '/login',
      query: { redirect: to.fullPath },
    })
  }
})
