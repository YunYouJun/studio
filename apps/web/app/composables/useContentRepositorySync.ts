import type { CampaignContentDriver } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, onMounted, onUnmounted, readonly, shallowRef, useFetch, watch } from '#imports'
import { getApiErrorMessage } from '../utils/api-errors'

export interface ContentRepositorySyncStatus {
  ahead: number
  behind: number
  branch: string
  canAutoPull: boolean
  clean: boolean
  connected: boolean
  diverged: boolean
  headCommitSha?: string
  remoteCommitSha?: string
  remoteAvailable: boolean
  repository: string
}

export interface ContentRepositoryStatus {
  branch: string
  driver: CampaignContentDriver
  repository: string
  sync: ContentRepositorySyncStatus | null
}

interface PullResult {
  action: 'fast_forwarded' | 'no_remote' | 'remote_unavailable' | 'up_to_date' | 'user_action_required'
  reconcile?: { errors: unknown[], unchanged: string[], updated: string[] }
  status: ContentRepositorySyncStatus
}

interface UseContentRepositorySyncOptions {
  onReconciled?: () => void
}

export function useContentRepositorySync(options: UseContentRepositorySyncOptions = {}) {
  const query = useFetch<ContentRepositoryStatus>('/api/content-repository', {
    key: 'studio-content-repository',
  })
  const actionPending = shallowRef(false)
  const actionError = shallowRef('')
  const lastAutoPullAt = shallowRef(0)
  const pending = computed(() => actionPending.value || query.status.value === 'pending')
  const errorMessage = computed(() => actionError.value || query.error.value?.message || '')

  async function run<T>(operation: () => Promise<T>): Promise<T | undefined> {
    actionPending.value = true
    actionError.value = ''
    try {
      return await operation()
    }
    catch (error) {
      actionError.value = getApiErrorMessage(error)
      return undefined
    }
    finally {
      actionPending.value = false
    }
  }

  async function connect(repositoryPath: string): Promise<boolean> {
    const result = await run(() => $fetch<ContentRepositoryStatus>('/api/content-repository/connect', {
      body: { repositoryPath },
      method: 'POST',
    }))
    if (!result)
      return false
    query.data.value = result
    return true
  }

  async function pull(pullOptions: { automatic?: boolean } = {}): Promise<PullResult | undefined> {
    if (query.data.value?.driver !== 'local')
      return undefined
    if (pullOptions.automatic && Date.now() - lastAutoPullAt.value < 30_000)
      return undefined
    if (pullOptions.automatic)
      lastAutoPullAt.value = Date.now()
    const result = await run(() => $fetch<PullResult>('/api/content-repository/pull', { method: 'POST' }))
    if (result) {
      await query.refresh()
      if (result.reconcile?.updated.length)
        options.onReconciled?.()
      return result
    }
    return undefined
  }

  async function push(): Promise<boolean> {
    if (query.data.value?.driver !== 'local')
      return false
    const result = await run(() => $fetch<{ status: ContentRepositorySyncStatus }>('/api/content-repository/push', { method: 'POST' }))
    if (!result)
      return false
    await query.refresh()
    return true
  }

  function handleWindowFocus(): void {
    void pull({ automatic: true })
  }

  onMounted(() => {
    window.addEventListener('focus', handleWindowFocus)
    if (query.data.value?.driver === 'local')
      void pull({ automatic: true })
  })
  onUnmounted(() => window.removeEventListener('focus', handleWindowFocus))
  watch(() => query.data.value?.driver, (driver) => {
    if (driver === 'local')
      void pull({ automatic: true })
  })

  return {
    connect,
    data: readonly(query.data),
    errorMessage,
    pending,
    pull,
    push,
    refresh: query.refresh,
  }
}
