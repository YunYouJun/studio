<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import {
  definePageMeta,
  useRuntimeConfig,
  useSeoMeta,
} from '#imports'
import { bootstrapStudioSessionFromHost } from '../utils/identity-bootstrap'
import { STUDIO_LOGIN_ERROR_KEY } from '../utils/sso-errors'

definePageMeta({ layout: false })

useSeoMeta({
  title: '登录',
  description: '使用云乐坊账号进入 YunYouJun Studio。',
})

const config = useRuntimeConfig()
const errorMessage = shallowRef('')
const isStarting = shallowRef(false)

onMounted(() => {
  if (config.public.studioDevAuthEnabled) {
    isStarting.value = true
    window.location.replace('/api/session/dev-login')
    return
  }

  errorMessage.value = window.sessionStorage.getItem(STUDIO_LOGIN_ERROR_KEY) ?? ''
})

async function startLogin(): Promise<void> {
  isStarting.value = true
  errorMessage.value = ''
  window.sessionStorage.removeItem(STUDIO_LOGIN_ERROR_KEY)

  try {
    const completed = await bootstrapStudioSessionFromHost({
      cloudbaseEnvId: String(config.public.cloudbaseEnvId),
      ssoClientId: String(config.public.ssoClientId),
      ssoExchangeUrl: String(config.public.ssoExchangeUrl),
      ssoOrigin: String(config.public.ssoOrigin),
      ssoRedirectUri: String(config.public.ssoRedirectUri),
    })
    if (completed)
      window.location.replace('/')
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
        这里只接受个人白名单中的云乐坊账号。身份凭证在完成一次性兑换后立即清除，Studio 只保存自己的 HttpOnly 会话。
      </p>
      <p v-if="errorMessage" class="login-error" role="alert">
        {{ errorMessage }}
      </p>
      <button class="login-action focus-ring" type="button" :disabled="isStarting" @click="startLogin">
        <span>{{ isStarting ? '正在跳转…' : '使用 yunle.fun 登录' }}</span>
        <span aria-hidden="true">→</span>
      </button>
      <p class="login-note">
        登录不会向 Studio 暴露手机号、主站 Cookie 或长期 CloudBase 会话。
      </p>
    </section>
  </main>
</template>
