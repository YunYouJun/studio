<script setup lang="ts">
import type { AgentProject, AgentReview, ReviewVideo } from '../../../shared/agent'
import { Check, CircleCheck, Link2, Monitor, Smartphone } from '@lucide/vue'
import { computed, shallowRef, useFetch, useRoute } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Button } from '../ui/button'

const props = defineProps<{ project: AgentProject }>()
const route = useRoute()
const { projectId } = props.project
const { data, status, error, refresh } = await useFetch<AgentReview>('/api/agent/review', {
  query: { projectId },
  key: `agent-review-${projectId}`,
  server: false,
  dedupe: 'cancel',
})
const player = shallowRef<HTMLVideoElement>()
const requestedId = shallowRef(String(route.query.asset ?? ''))
let firstLoad = true
const pendingTime = shallowRef(Math.max(0, Number(route.query.t) || 0))
const copied = shallowRef('')
const failed = shallowRef(false)
const selected = computed(() => data.value?.videos.find(v => v.id === requestedId.value) ?? data.value?.videos[0])
const outdated = computed(() => !!route.query.sha && data.value?.videos.find(v => v.id === route.query.asset)?.sha256 !== route.query.sha)
let resume = false

function name(video: ReviewVideo) {
  if (video.short)
    return '短片'
  if (!video.width || !video.height)
    return video.id
  return video.width > video.height ? '横屏主片' : '竖屏主片'
}
function format(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':')
}
function switchTo(next: ReviewVideo) {
  if (next.id === selected.value?.id)
    return
  const current = selected.value
  const sameCut = current?.short === next.short && current?.seconds && current.seconds === next.seconds
  pendingTime.value = sameCut ? player.value?.currentTime ?? 0 : 0
  resume = !!sameCut && !!player.value && !player.value.paused
  requestedId.value = next.id
  copied.value = ''
  failed.value = false
}
function ready() {
  const video = player.value
  if (!video)
    return
  if (Number.isFinite(pendingTime.value) && pendingTime.value > 0 && (!firstLoad || !outdated.value))
    video.currentTime = Math.min(pendingTime.value, video.duration)
  firstLoad = false
  if (resume)
    void video.play().catch(() => {})
  resume = false
  pendingTime.value = 0
}
async function copyTime() {
  if (!selected.value || !player.value)
    return
  const t = player.value.currentTime
  const url = new URL('/review', window.location.origin)
  url.search = new URLSearchParams({ project: projectId, asset: selected.value.id, sha: selected.value.sha256, t: t.toFixed(2) }).toString()
  try {
    await navigator.clipboard.writeText(url.href)
    copied.value = `已复制 ${format(t)}`
  }
  catch { copied.value = '复制失败' }
}
</script>

<template>
  <div v-if="error" role="alert" class="stage">
    {{ getApiErrorMessage(error) }}
    <Button variant="outline" size="sm" @click="refresh()">
      重新校验
    </Button>
  </div>
  <div v-else-if="!selected || status === 'pending'" class="stage" role="status">
    正在校验定稿和质检报告…
  </div>
  <template v-else>
    <div class="stage" :class="{ wide: (selected.width ?? 0) > (selected.height ?? 0) }">
      <video v-if="!failed" :key="selected.url" ref="player" :src="selected.url" controls playsinline preload="auto" :aria-label="name(selected)" @loadedmetadata="ready" @error="failed = true" />
      <template v-else>
        无法播放，请核对版本或浏览器解码支持。
        <Button variant="outline" size="sm" @click="failed = false; refresh()">
          重新加载
        </Button>
      </template>
    </div>
    <div v-if="outdated" role="status">
      链接对应的成片已更新，当前展示最新定稿。
    </div>
    <div class="versions" role="group" aria-label="切换成片">
      <button v-for="item in data?.videos" :key="item.id" class="cut focus-ring" :aria-pressed="selected.id === item.id" type="button" @click="switchTo(item)">
        <component :is="(item.width ?? 0) > (item.height ?? 0) ? Monitor : Smartphone" :size="19" />
        <span>
          <strong>{{ name(item) }}</strong>
          <small>{{ item.width && item.height ? `${item.width} × ${item.height}` : item.id }}</small>
        </span>
        <time v-if="item.seconds">{{ format(item.seconds) }}</time>
      </button>
    </div>
    <div class="facts">
      <span><CircleCheck :size="14" /> 已校验</span>
      <code :title="selected.sha256">SHA256 {{ selected.sha256.slice(0, 10) }}</code>
      <span v-if="selected.fps">{{ selected.fps }} fps</span>
      <span>{{ (selected.bytes / 1024 ** 2).toFixed(1) }} MiB</span>
      <Button variant="outline" size="sm" :disabled="failed" @click="copyTime">
        <Check v-if="copied.startsWith('已复制')" :size="14" /><Link2 v-else :size="14" />
        {{ copied || '复制当前时间链接' }}
      </Button>
    </div>
  </template>
</template>

<style scoped>
.stage { min-width: 0; background: #070a10; color: #d3dbe5; border-radius: var(--radius-panel); overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 12px; height: var(--viewer-height); font-size: var(--text-sm); }
video { display: block; width: 100%; height: 100%; object-fit: contain; }
.versions { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 10px; }
.cut { border: 1px solid var(--line); background: var(--surface); border-radius: var(--radius-control); color: var(--ink); display: flex; align-items: center; text-align: left; gap: 10px; padding: 12px; font-size: var(--text-sm); cursor: pointer; }
.cut:hover { border-color: var(--line-strong); }
.cut[aria-pressed=true] { background: var(--selection-background); border-color: var(--interactive); color: var(--interactive); }
.cut span { display: grid; gap: 3px; }
small, time { font: var(--text-xs) var(--font-mono); color: var(--ink-soft); }
time, .facts button { margin-left: auto; }
.facts, .facts span { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; font-size: var(--text-xs); color: var(--ink-soft); }
.facts span:first-child { gap: 5px; color: var(--success); }
@media (max-width: 950px) {
  .wide { height: auto; aspect-ratio: 16 / 9; }
}
@media (max-width: 620px) {
  .versions { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .cut { display: grid; justify-items: center; padding: 10px 2px; gap: 5px; text-align: center; }
  time { margin: auto; }
  .cut small { font-size: 10px; }
  .facts { gap: 8px; }
}
</style>
