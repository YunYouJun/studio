<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import {
  definePageMeta,
  useRoute,
  useRuntimeConfig,
  useSeoMeta,
} from '#imports'
import { consumeLoginRedirect, rememberLoginRedirect, resolveLoginRedirect } from '../../config/login-redirect'
import { bootstrapStudioSessionFromHost } from '../utils/identity-bootstrap'
import { STUDIO_LOGIN_ERROR_KEY } from '../utils/sso-errors'

definePageMeta({ layout: false })

useSeoMeta({
  title: '登录',
  description: '使用云乐坊账号进入 YunYouJun Studio。',
})

const config = useRuntimeConfig()
const route = useRoute()
const errorMessage = shallowRef('')
const isStarting = shallowRef(false)

onMounted(() => {
  if (config.public.studioDevAuthEnabled) {
    isStarting.value = true
    window.location.replace(`/api/session/dev-login?redirect=${encodeURIComponent(resolveLoginRedirect(route.query.redirect))}`)
    return
  }

  try {
    errorMessage.value = window.sessionStorage.getItem(STUDIO_LOGIN_ERROR_KEY) ?? ''
  }
  catch {
    // Login remains available when browser storage is disabled.
  }
})

async function startLogin(): Promise<void> {
  isStarting.value = true
  errorMessage.value = ''
  try {
    window.sessionStorage.removeItem(STUDIO_LOGIN_ERROR_KEY)
    rememberLoginRedirect(window.sessionStorage, route.query.redirect)
  }
  catch {
    // Browser storage is optional for starting authentication.
  }

  try {
    const completed = await bootstrapStudioSessionFromHost({
      cloudbaseEnvId: String(config.public.cloudbaseEnvId),
      ssoClientId: String(config.public.ssoClientId),
      ssoExchangeUrl: String(config.public.ssoExchangeUrl),
      ssoOrigin: String(config.public.ssoOrigin),
      ssoRedirectUri: String(config.public.ssoRedirectUri),
    })
    if (completed) {
      let destination = resolveLoginRedirect(route.query.redirect)
      try {
        destination = consumeLoginRedirect(window.sessionStorage)
      }
      catch {
        // Fall back to the current login query when storage is unavailable.
      }
      window.location.replace(destination)
    }
  }
  catch {
    errorMessage.value = '无法发起云乐坊登录，请检查网络与运行配置。'
    isStarting.value = false
  }
}
</script>

<template>
  <main class="login-shell">
    <section class="login-card">
      <div class="login-orbit" aria-hidden="true">
        <i />
      </div>
      <p class="utility-label">
        Private creator operations
      </p>
      <h1>YunYouJun<br><em>Studio</em></h1>
      <p class="login-intro">
        使用已获授权的云乐坊账号，继续管理你的创作与发布。
      </p>
      <p v-if="errorMessage" class="login-error" role="alert">
        {{ errorMessage }}
      </p>
      <button class="login-action focus-ring" type="button" :disabled="isStarting" @click="startLogin">
        <span>{{ isStarting ? '正在跳转…' : '使用 yunle.fun 登录' }}</span>
        <span aria-hidden="true">→</span>
      </button>
      <p class="login-note">
        登录完成后，将返回你刚才打开的页面。
      </p>
    </section>
  </main>
</template>
