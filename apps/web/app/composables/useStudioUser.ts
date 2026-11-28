import { computed, useRuntimeConfig } from '#imports'
import {
  STUDIO_LOCAL_USER_HANDLE,
  STUDIO_LOCAL_USER_ID,
  STUDIO_LOCAL_USER_NAME,
} from '#shared/local-user'

export function useStudioUser() {
  const config = useRuntimeConfig()
  const user = computed(() => ({
    handle: STUDIO_LOCAL_USER_HANDLE,
    name: STUDIO_LOCAL_USER_NAME,
    uid: String(config.public.studioUserId || STUDIO_LOCAL_USER_ID),
  }))

  return { user }
}
