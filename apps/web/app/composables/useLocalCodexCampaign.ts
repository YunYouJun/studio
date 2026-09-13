import type { Ref } from 'vue'
import type {
  LocalCodexConversation,
  LocalCodexRun,
  LocalCodexSnapshot,
} from '../../shared/local-codex'
import { $fetch } from 'ofetch'
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from '#imports'
import { getApiErrorMessage } from '../utils/api-errors'

export function useLocalCodexCampaign(campaignId: Ref<string>) {
  const snapshot = shallowRef<LocalCodexSnapshot>()
  const pending = shallowRef(false)
  const errorMessage = shallowRef('')
  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const latestRun = computed<LocalCodexRun | undefined>(() => snapshot.value?.conversation.runs.at(-1))
  const activeRun = computed(() => {
    const run = latestRun.value
    return run?.status === 'running' || run?.status === 'waiting_for_input' ? run : undefined
  })

  function schedulePoll(): void {
    if (pollTimer)
      clearTimeout(pollTimer)
    if (disposed || !activeRun.value)
      return
    pollTimer = setTimeout(() => void refresh(), 1500)
  }

  async function refresh(): Promise<void> {
    if (disposed || !campaignId.value)
      return
    try {
      snapshot.value = await $fetch<LocalCodexSnapshot>(`/api/local-codex/campaigns/${campaignId.value}`)
      errorMessage.value = ''
    }
    catch (error) {
      errorMessage.value = getApiErrorMessage(error)
    }
    finally {
      schedulePoll()
    }
  }

  async function mutate(path: string, options: { body?: Record<string, unknown>, method: 'DELETE' | 'POST' }): Promise<LocalCodexConversation | undefined> {
    pending.value = true
    errorMessage.value = ''
    try {
      const conversation = await $fetch<LocalCodexConversation>(`/api/local-codex/campaigns/${campaignId.value}${path}`, options)
      if (snapshot.value)
        snapshot.value = { ...snapshot.value, conversation }
      await refresh()
      return conversation
    }
    catch (error) {
      errorMessage.value = getApiErrorMessage(error)
    }
    finally {
      pending.value = false
      schedulePoll()
    }
  }

  async function start(instruction: string): Promise<void> {
    await mutate('/turns', { body: { instruction }, method: 'POST' })
  }

  async function interrupt(): Promise<void> {
    await mutate('/interrupt', { method: 'POST' })
  }

  async function respond(body: { answers?: Record<string, string[]>, decision?: 'accept' | 'cancel' | 'decline', requestId: number | string }): Promise<void> {
    await mutate('/respond', { body, method: 'POST' })
  }

  async function clearHistory(): Promise<void> {
    await mutate('/history', { method: 'DELETE' })
  }

  watch(campaignId, () => {
    snapshot.value = undefined
    void refresh()
  })
  onMounted(() => void refresh())
  onBeforeUnmount(() => {
    disposed = true
    if (pollTimer)
      clearTimeout(pollTimer)
  })

  return {
    activeRun,
    clearHistory,
    errorMessage,
    interrupt,
    latestRun,
    pending,
    refresh,
    respond,
    snapshot,
    start,
  }
}
