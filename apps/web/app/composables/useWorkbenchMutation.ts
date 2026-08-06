import { readonly, shallowRef } from '#imports'
import { getApiErrorMessage } from '../utils/api-errors'

export function useWorkbenchMutation() {
  const pending = shallowRef(false)
  const errorMessage = shallowRef('')

  async function run<T>(operation: () => Promise<T>): Promise<T | undefined> {
    pending.value = true
    errorMessage.value = ''
    try {
      return await operation()
    }
    catch (error) {
      errorMessage.value = getApiErrorMessage(error)
      return undefined
    }
    finally {
      pending.value = false
    }
  }

  function clearError(): void {
    errorMessage.value = ''
  }

  return {
    clearError,
    errorMessage: readonly(errorMessage),
    pending: readonly(pending),
    run,
  }
}
