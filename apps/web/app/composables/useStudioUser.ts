import type { StudioUser } from '#shared/local-user'
import { computed, useNuxtData, useRuntimeConfig } from '#imports'
import { resolveStudioLocalUser } from '#shared/local-user'

export function useStudioUser() {
  const config = useRuntimeConfig()
  const accountEnabled = String(config.public.studioAuthEnabled) === 'true'
  const { data: session } = useNuxtData<{ user: StudioUser | null }>('studio-account')
  const user = computed<StudioUser | null>(() => accountEnabled
    ? (session.value?.user ?? null)
    : resolveStudioLocalUser(config.public.studioUserId))

  return { accountEnabled, user }
}
