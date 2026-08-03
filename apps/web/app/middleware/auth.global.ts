import {
  defineNuxtRouteMiddleware,
  navigateTo,
  useUserSession,
} from '#imports'

export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()

  if (to.path === '/login') {
    if (loggedIn.value)
      return navigateTo('/')
    return
  }

  if (!loggedIn.value) {
    return navigateTo({
      path: '/login',
      query: { redirect: to.fullPath },
    })
  }
})
