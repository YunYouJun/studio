import { consumeSsoRedirect, hasSsoRedirectResult } from '@yunlefun/sso'
import { defineNuxtPlugin, useRuntimeConfig, useUserSession } from '#imports'
import { consumeLoginRedirect } from '../../config/login-redirect'
import { exchangeStudioAuthorization } from '../utils/identity-bootstrap'
import { recordStudioLoginError, STUDIO_LOGIN_ERROR_KEY } from '../utils/sso-errors'

export default defineNuxtPlugin(async () => {
  const hasRedirect = hasSsoRedirectResult(window.location.hash)
  let redirect: ReturnType<typeof consumeSsoRedirect>

  try {
    redirect = consumeSsoRedirect()
  }
  catch {
    recordStudioLoginError('云乐坊登录回调校验失败，请重新登录。')
    return
  }

  if (!redirect) {
    if (hasRedirect)
      recordStudioLoginError('云乐坊登录状态已失效，请重新登录。')
    return
  }
  if (!redirect.ok) {
    recordStudioLoginError(`云乐坊登录未完成：${redirect.reason}`)
    return
  }

  const config = useRuntimeConfig()
  try {
    await exchangeStudioAuthorization(redirect, {
      cloudbaseEnvId: String(config.public.cloudbaseEnvId),
      ssoExchangeUrl: String(config.public.ssoExchangeUrl),
    })
  }
  catch (error) {
    const message = error instanceof Error && error.message.includes('personal allowlist')
      ? '当前云乐坊账号不在 Studio 个人白名单中。'
      : '云乐坊登录未完成，请检查 Studio 配置后重试。'
    recordStudioLoginError(message)
    return
  }

  let destination = '/'
  try {
    window.sessionStorage.removeItem(STUDIO_LOGIN_ERROR_KEY)
    destination = consumeLoginRedirect(window.sessionStorage)
  }
  catch {
    // Completing login must not depend on sessionStorage availability.
  }
  await useUserSession().fetch()
  window.location.replace(destination)
})
