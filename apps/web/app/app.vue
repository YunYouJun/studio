<script setup lang="ts">
import { NuxtLayout, NuxtPage } from '#components'
import { computed, onMounted, onUnmounted, useFetch, useRoute } from '#imports'
import { Button } from './components/ui/button'
import { useStudioUser } from './composables/useStudioUser'

const route = useRoute()
const { accountEnabled, user } = useStudioUser()
const { error, status, refresh } = useFetch('/api/session', {
  immediate: accountEnabled,
  key: 'studio-account',
  server: false,
  watch: false,
})
function checkAccount() {
  void refresh()
}
if (accountEnabled) {
  onMounted(() => window.addEventListener('focus', checkAccount))
  onUnmounted(() => window.removeEventListener('focus', checkAccount))
}
const signInError = computed(() => {
  switch (route.query['studio-login']) {
    case 'forbidden':
      return '该云乐坊账号没有此工作区的访问权限。'
    case 'invalid':
      return '登录已取消或授权已过期，请重新登录。'
    case 'failed':
      return '登录验证失败，请重试。'
    default:
      return ''
  }
})
</script>

<template>
  <NuxtLayout v-if="!accountEnabled || user">
    <NuxtPage />
  </NuxtLayout>
  <main v-else class="studio-login">
    <section aria-labelledby="studio-login-title" class="studio-login-panel">
      <h1 id="studio-login-title">
        Studio
      </h1>
      <p v-if="status === 'idle' || status === 'pending'" role="status">
        正在检查登录状态…
      </p>
      <template v-else-if="error">
        <p role="alert">
          无法检查登录状态，请确认当前地址和 Studio 登录配置。
        </p>
        <Button @click="refresh()">
          重试
        </Button>
      </template>
      <template v-else>
        <p v-if="signInError" role="alert">
          {{ signInError }}
        </p>
        <form action="/api/session/login" method="post">
          <input type="hidden" name="returnTo" :value="route.fullPath">
          <Button type="submit">
            {{ route.query['studio-login'] === 'forbidden' ? '切换云乐坊账号' : '使用云乐坊账号登录' }}
          </Button>
        </form>
      </template>
    </section>
  </main>
</template>

<style scoped>
.studio-login {
  min-height: 100dvh;
  padding: var(--space-4);
  display: grid;
  place-items: center;
}

.studio-login-panel {
  display: grid;
  gap: var(--space-4);
  width: min(100%, 26rem);
  padding: var(--space-6);
  border: 1px solid var(--chrome-line);
  border-radius: var(--radius-panel);
  background: var(--surface);
}

.studio-login-panel h1 {
  font-size: 1.5rem;
  font-weight: 700;
}
</style>
