import type { ReleasePlan, ReleaseProject, ReleaseRequest } from '#shared/drive-releases'
import { $fetch } from 'ofetch'
import { computed, onMounted, shallowRef, useRoute, watch } from '#imports'
import { getApiErrorMessage } from '../utils/api-errors'

function send<T>(body: ReleaseRequest) {
  return $fetch<T>('/api/tools/sync/releases', { method: 'POST', body, retry: 0 })
}

export function useDriveReleases() {
  const route = useRoute()
  const projects = shallowRef<ReleaseProject[]>([])
  const projectId = shallowRef(typeof route.query.project === 'string' ? route.query.project : '')
  const project = computed(() => projects.value.find(p => p.projectId === projectId.value))
  const busy = shallowRef(false)
  const error = shallowRef('')
  const plan = shallowRef<ReleasePlan>()
  const keep = shallowRef<1 | 3>(3)
  const automatic = shallowRef(false)

  function reset() {
    keep.value = project.value?.keep ?? 3
    automatic.value = project.value?.automatic ?? false
    error.value = ''
    plan.value = undefined
  }
  watch(projectId, reset)
  watch([keep, automatic], () => {
    plan.value = undefined
  })
  async function refresh() {
    projects.value = (await send<{ projects: ReleaseProject[] }>({ action: 'list' })).projects
    if (!project.value)
      projectId.value = projects.value[0]?.projectId ?? ''
  }
  async function run(action: ReleaseRequest['action']) {
    if (busy.value || (action !== 'list' && !project.value))
      return
    const planId = plan.value?.planId
    if (action === 'apply' && !planId)
      return
    busy.value = true
    error.value = ''
    plan.value = undefined
    const options = { projectId: projectId.value, keep: keep.value, automatic: automatic.value }
    try {
      if (action === 'list' || action === 'pause') {
        if (action === 'pause')
          await send({ action, projectId: options.projectId })
        await refresh()
        reset()
      }
      else if (action === 'preview') {
        plan.value = await send<ReleasePlan>({ action, ...options })
      }
      else if (planId) {
        plan.value = await send<ReleasePlan>({ action, planId, ...options })
        await refresh()
      }
    }
    catch (e) {
      error.value = getApiErrorMessage(e)
      if (action === 'apply')
        await refresh().catch(() => {})
    }
    finally {
      busy.value = false
    }
  }
  onMounted(() => {
    void run('list')
  })
  return { automatic, busy, error, keep, plan, project, projectId, projects, run }
}
