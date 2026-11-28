<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { NuxtLink } from '#components'
import { computed, useRoute } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Button } from './button'

interface Props {
  backLabel?: string
  backTo?: string
  error: unknown
  title: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ retry: [] }>()
const route = useRoute()

const statusCode = computed(() => {
  if (!props.error || typeof props.error !== 'object')
    return undefined
  const record = props.error as { statusCode?: unknown, status?: unknown, data?: { statusCode?: unknown } }
  const code = record.data?.statusCode ?? record.statusCode ?? record.status
  return typeof code === 'number' ? code : undefined
})

const isUnauthorized = computed(() => statusCode.value === 401)
const message = computed(() => {
  if (statusCode.value === 404)
    return '未找到对应内容或记录，请检查链接或返回控制台。'
  return getApiErrorMessage(props.error)
})
const loginHref = computed(() => `/login?redirect=${encodeURIComponent(route.fullPath)}`)
</script>

<template>
  <div class="control-error" role="alert">
    <strong>{{ props.title }}</strong>
    <p>{{ message }}</p>
    <div class="studio-error-actions">
      <a v-if="isUnauthorized" class="ui-button ui-button--primary ui-button--default focus-ring" :href="loginHref">
        重新登录
      </a>
      <Button variant="outline" @click="emit('retry')">
        <RefreshCw :size="15" />重试
      </Button>
      <NuxtLink v-if="props.backTo" class="ui-button ui-button--ghost ui-button--default focus-ring" :to="props.backTo">
        {{ props.backLabel || '返回' }}
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.studio-error-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
</style>
