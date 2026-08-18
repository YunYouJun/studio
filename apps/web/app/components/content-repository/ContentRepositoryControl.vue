<script setup lang="ts">
import { ArrowDownToLine, ArrowUpFromLine, FolderGit2, GitBranch, RefreshCw } from '@lucide/vue'
import { computed, shallowRef } from '#imports'
import { useContentRepositorySync } from '../../composables/useContentRepositorySync'
import { Button } from '../ui/button'
import { Input } from '../ui/input'

interface Emits {
  changed: []
}

const emit = defineEmits<Emits>()
const repositoryPath = shallowRef('')
const showConnection = shallowRef(false)
const { connect, data, errorMessage, pending, pull, push, refresh } = useContentRepositorySync({
  onReconciled: () => emit('changed'),
})

const syncLabel = computed(() => {
  const sync = data.value?.sync
  if (!sync)
    return data.value?.driver === 'github' ? 'GitHub canonical' : 'In-memory preview'
  if (!sync.connected)
    return sync.clean ? 'Local only' : 'Uncommitted changes'
  if (!sync.remoteAvailable)
    return 'Offline · local available'
  if (sync.diverged)
    return 'Branches diverged'
  if (!sync.clean)
    return 'Uncommitted changes'
  if (sync.behind)
    return `${sync.behind} commit behind`
  if (sync.ahead)
    return `${sync.ahead} commit ahead`
  return 'Up to date'
})

const syncTone = computed(() => {
  const sync = data.value?.sync
  if (!sync)
    return 'ready'
  if (!sync.remoteAvailable)
    return 'attention'
  if (sync.clean && !sync.diverged && !sync.behind)
    return 'ready'
  return sync.canAutoPull ? 'update' : 'attention'
})

async function connectRepository(): Promise<void> {
  if (!repositoryPath.value.trim())
    return
  if (await connect(repositoryPath.value.trim())) {
    repositoryPath.value = ''
    showConnection.value = false
    emit('changed')
  }
}

async function pullRepository(): Promise<void> {
  await pull()
}

async function pushRepository(): Promise<void> {
  if (await push())
    emit('changed')
}
</script>

<template>
  <section class="content-repository-control" :data-tone="syncTone" aria-label="Campaign Git 内容仓库">
    <div class="repository-identity">
      <span class="repository-icon"><FolderGit2 :size="17" /></span>
      <div>
        <span>CONTENT REPOSITORY</span>
        <strong>{{ data?.repository || '正在读取…' }}</strong>
      </div>
    </div>

    <div class="repository-state">
      <GitBranch :size="14" />
      <span>{{ data?.branch ?? 'main' }}</span>
      <i />
      <strong>{{ syncLabel }}</strong>
      <code v-if="data?.sync?.headCommitSha">{{ data.sync.headCommitSha.slice(0, 8) }}</code>
    </div>

    <div v-if="data?.driver === 'local'" class="repository-actions">
      <Button size="sm" variant="ghost" :disabled="pending" @click="showConnection = !showConnection">
        连接本地仓库
      </Button>
      <Button size="sm" variant="outline" :disabled="pending" @click="pullRepository">
        <ArrowDownToLine :size="14" />安全拉取
      </Button>
      <Button size="sm" variant="outline" :disabled="pending || !data.sync?.ahead || data.sync?.behind > 0" @click="pushRepository">
        <ArrowUpFromLine :size="14" />推送
      </Button>
      <Button size="icon" variant="ghost" :disabled="pending" aria-label="刷新 Git 状态" @click="refresh">
        <RefreshCw :class="{ spinning: pending }" :size="15" />
      </Button>
    </div>

    <form v-if="showConnection && data?.driver === 'local'" class="repository-connect" @submit.prevent="connectRepository">
      <label for="content-repository-path">本地 Git 仓库绝对路径</label>
      <Input id="content-repository-path" v-model="repositoryPath" autocomplete="off" placeholder="/Users/name/studio-content" />
      <Button size="sm" :disabled="pending || !repositoryPath.trim()" type="submit">
        授权并连接
      </Button>
    </form>

    <p v-if="errorMessage" class="repository-error" role="alert">
      {{ errorMessage }}
    </p>
  </section>
</template>

<style scoped>
.content-repository-control {
  display: grid;
  align-items: center;
  gap: 14px 22px;
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--success);
  border-radius: 7px;
  background: var(--panel-background);
  grid-template-columns: minmax(220px, 1fr) auto auto;
}

.content-repository-control[data-tone='update'] {
  border-left-color: var(--warning);
}

.content-repository-control[data-tone='attention'] {
  border-left-color: var(--danger);
}

.repository-identity,
.repository-state,
.repository-actions {
  display: flex;
  align-items: center;
}

.repository-identity {
  min-width: 0;
  gap: 11px;
}

.repository-icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  place-items: center;
  color: var(--interactive);
  background: rgb(var(--interactive-rgb) / 0.08);
}

.repository-identity div {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.repository-identity span,
.repository-state,
.repository-connect label {
  color: var(--ink-faint);
  font-family: 'IBM Plex Mono', 'SFMono-Regular', monospace;
  font-size: 0.52rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.repository-identity strong {
  overflow: hidden;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.66rem;
  font-weight: 520;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repository-state {
  gap: 7px;
  white-space: nowrap;
}

.repository-state i {
  width: 4px;
  height: 4px;
  background: currentColor;
}

.repository-state strong {
  color: var(--ink);
  font-weight: 520;
}

.repository-state code {
  color: var(--interactive);
}

.repository-actions {
  justify-content: flex-end;
  gap: 6px;
}

.repository-connect {
  display: grid;
  align-items: end;
  gap: 6px 10px;
  grid-column: 1 / -1;
  grid-template-columns: minmax(0, 1fr) auto;
}

.repository-connect label {
  grid-column: 1 / -1;
}

.repository-error {
  margin: 0;
  color: var(--danger);
  font-size: 0.7rem;
  grid-column: 1 / -1;
}

.spinning {
  animation: repository-spin 700ms linear infinite;
}

@keyframes repository-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 1080px) {
  .content-repository-control {
    grid-template-columns: 1fr auto;
  }

  .repository-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}

@media (max-width: 720px) {
  .content-repository-control,
  .repository-connect {
    grid-template-columns: 1fr;
  }

  .repository-state,
  .repository-actions,
  .repository-connect {
    grid-column: 1;
  }
}
</style>
