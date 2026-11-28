<script setup lang="ts">
import type { CachedRecording, RecordingCaptureSession } from '../../../shared/recording-capture-types'
import { ArrowLeft, Download, RotateCcw } from '@lucide/vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import { $fetch } from 'ofetch'
import { computed, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useRoute, useSeoMeta } from '#imports'
import { BrowserRecordingCache, matchesLegacyRecordingRoute } from '../../utils/browser-recording-cache'

const route = useRoute()
const routeId = computed(() => String(route.params.id ?? ''))
const targetUrl = computed(() => `/campaigns/${encodeURIComponent(routeId.value)}?tab=recording-script`)

const checking = shallowRef(true)
const campaignExists = shallowRef<boolean | undefined>()
const cacheError = shallowRef('')
const takesLoaded = shallowRef(false)
const draftsLoaded = shallowRef(false)
const cacheReadComplete = computed(() => takesLoaded.value && draftsLoaded.value)
const matchingTakes = shallowRef<CachedRecording[]>([])
const otherTakes = shallowRef<CachedRecording[]>([])
const matchingDrafts = shallowRef<RecordingCaptureSession[]>([])
const showAllCached = shallowRef(false)
const recoveringId = shallowRef('')
const recoveryStatus = shallowRef('')
const audioUrls = shallowRef<Map<string, string>>(new Map())

let unmounted = false

const visibleTakes = computed(() => (showAllCached.value && !matchingTakes.value.length ? otherTakes.value : matchingTakes.value))
const existingCampaignNotice = computed(() => {
  if (takesLoaded.value && draftsLoaded.value)
    return `此页面已迁至企划提词视图；当前浏览器保留 ${matchingTakes.value.length} 条关联缓存录音与 ${matchingDrafts.value.length} 份未完成草稿。新视图可能使用不同的缓存桶，建议先在此下载保存再前往新页面。`
  if (takesLoaded.value)
    return `此页面已迁至企划提词视图；当前浏览器已读取到 ${matchingTakes.value.length} 条关联缓存录音，分片草稿缓存读取失败。为避免遗漏未完成草稿，已暂停自动跳转。`
  if (draftsLoaded.value)
    return `此页面已迁至企划提词视图；当前浏览器已读取到 ${matchingDrafts.value.length} 份未完成分片草稿，已保存录音缓存读取失败。为避免遗漏缓存，已暂停自动跳转。`
  return '此页面已迁至企划提词视图；但无法读取当前浏览器的本地录音缓存。为避免遗漏旧缓存，已暂停自动跳转。'
})

useSeoMeta({ title: '旧录音入口恢复 · Studio' })

function registerAudioUrl(take: CachedRecording): void {
  if (unmounted)
    return
  const next = new Map(audioUrls.value)
  const previous = next.get(take.id)
  if (previous)
    URL.revokeObjectURL(previous)
  next.set(take.id, URL.createObjectURL(take.blob))
  audioUrls.value = next
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function downloadTakeAudio(take: CachedRecording): void {
  downloadBlob(take.blob, take.filename)
}

function downloadTakeMetadata(take: CachedRecording): void {
  const payload = JSON.stringify({
    deviceLabel: take.deviceLabel,
    durationMs: take.durationMs,
    filename: take.filename,
    id: take.id,
    mimeType: take.mimeType,
    recordedAt: take.recordedAt,
    recovered: take.recovered ?? false,
    source: take.source,
  }, null, 2)
  downloadBlob(new Blob([payload], { type: 'application/json' }), `${take.filename}.source.json`)
}

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function getIndexedDbFactory(): { error?: string, factory?: IDBFactory } {
  if (typeof window === 'undefined')
    return { error: '当前环境无法读取浏览器本地录音缓存。' }
  try {
    const factory = window.indexedDB
    if (!factory)
      return { error: '当前浏览器未启用本地录音缓存（IndexedDB 不可用）。' }
    return { factory }
  }
  catch (error) {
    return { error: error instanceof Error ? error.message : '访问浏览器本地录音缓存失败。' }
  }
}

async function recoverDraftCopy(draft: RecordingCaptureSession): Promise<void> {
  const { error: idbError, factory } = getIndexedDbFactory()
  if (!factory) {
    if (!unmounted && idbError)
      cacheError.value = idbError
    return
  }
  recoveringId.value = draft.id
  recoveryStatus.value = ''
  try {
    const recovered = await new BrowserRecordingCache(factory).recoverDraft(draft.id, true)
    if (unmounted)
      return
    if (!recovered) {
      recoveryStatus.value = `草稿 ${draft.id} 暂无可拼装的连续音频分片。`
      return
    }
    registerAudioUrl(recovered)
    matchingTakes.value = [
      ...matchingTakes.value.filter(item => item.id !== recovered.id),
      recovered,
    ].sort((left, right) => left.recordedAt.localeCompare(right.recordedAt))
    recoveryStatus.value = `已只读恢复录音 ${recovered.filename}，请先试听并下载原件。`
  }
  catch (error) {
    if (!unmounted)
      cacheError.value = error instanceof Error ? error.message : '恢复本地草稿失败。'
  }
  finally {
    if (!unmounted)
      recoveringId.value = ''
  }
}

onMounted(async () => {
  const id = routeId.value
  let hasCampaign = false
  try {
    await $fetch(`/api/campaigns/${encodeURIComponent(id)}`)
    hasCampaign = true
  }
  catch {
    hasCampaign = false
  }
  if (unmounted)
    return
  campaignExists.value = hasCampaign

  let takesMatch: CachedRecording[] = []
  let draftsMatch: RecordingCaptureSession[] = []
  let takesOk = false
  let draftsOk = false

  const { error: idbError, factory } = getIndexedDbFactory()
  if (!factory) {
    if (idbError)
      cacheError.value = idbError
  }
  else {
    const cache = new BrowserRecordingCache(factory)
    const [takesResult, draftsResult] = await Promise.allSettled([cache.loadAll(), cache.loadAllDrafts()])
    if (unmounted)
      return

    const errors: string[] = []
    if (takesResult.status === 'fulfilled') {
      takesOk = true
      takesMatch = takesResult.value.filter(item => matchesLegacyRecordingRoute(item.source, id))
      matchingTakes.value = takesMatch
      otherTakes.value = takesResult.value
    }
    else {
      errors.push(takesResult.reason instanceof Error ? takesResult.reason.message : '读取已保存录音缓存失败。')
    }

    if (draftsResult.status === 'fulfilled') {
      draftsOk = true
      draftsMatch = draftsResult.value.filter(item => matchesLegacyRecordingRoute(item.source, id))
      matchingDrafts.value = draftsMatch
    }
    else {
      errors.push(draftsResult.reason instanceof Error ? draftsResult.reason.message : '读取分片草稿缓存失败。')
    }

    if (errors.length)
      cacheError.value = errors.join(' ')
  }

  if (hasCampaign && !unmounted && takesOk && draftsOk && takesMatch.length === 0 && draftsMatch.length === 0) {
    void navigateTo(targetUrl.value, { replace: true })
    return
  }

  if (unmounted)
    return

  takesLoaded.value = takesOk
  draftsLoaded.value = draftsOk

  for (const take of otherTakes.value)
    registerAudioUrl(take)

  checking.value = false
})

onBeforeUnmount(() => {
  unmounted = true
  for (const url of audioUrls.value.values())
    URL.revokeObjectURL(url)
  audioUrls.value = new Map()
})
</script>

<template>
  <div v-if="checking" class="control-loading">
    <span />
    <p>
      正在核对旧录音入口与本地缓存…
    </p>
  </div>

  <main v-else class="legacy-recovery">
    <nav class="legacy-nav">
      <NuxtLink to="/recordings" class="legacy-back">
        <ArrowLeft :size="14" />返回录音工作台
      </NuxtLink>
      <span>旧录音入口恢复</span>
    </nav>

    <header class="legacy-header">
      <h1>{{ campaignExists ? '已迁往企划工作台提词视图' : '未找到对应正式企划，请先抢救本地缓存录音' }}</h1>
      <p v-if="campaignExists">
        {{ existingCampaignNotice }}
      </p>
      <p v-else>
        未找到编号为「{{ routeId }}」的正式企划（该链接可能是旧本地草稿入口）。下方列出当前浏览器 IndexedDB 中可抢救的录音与分片草稿。
      </p>
      <div class="legacy-actions">
        <NuxtLink v-if="campaignExists" :to="targetUrl" class="legacy-link-primary">
          前往企划提词视图
        </NuxtLink>
        <NuxtLink to="/recordings" class="legacy-link-secondary">
          前往录音工作台首页
        </NuxtLink>
      </div>
    </header>

    <p v-if="cacheError" class="legacy-alert" role="alert">
      {{ cacheError }}
    </p>
    <p v-if="recoveryStatus" class="legacy-status" role="status">
      {{ recoveryStatus }}
    </p>

    <section v-if="visibleTakes.length" class="legacy-section">
      <h2>{{ showAllCached && !matchingTakes.length ? '浏览器全部缓存录音' : '匹配的本地缓存录音' }}</h2>
      <ul class="legacy-list">
        <li v-for="take in visibleTakes" :key="take.id" class="legacy-card">
          <div class="legacy-card-head">
            <div>
              <strong>{{ take.filename }}</strong>
              <p class="legacy-meta">
                {{ take.source.label }} · 版本 {{ take.source.revision }} · {{ formatDuration(take.durationMs) }} · {{ take.recordedAt }}
              </p>
            </div>
            <div class="legacy-card-actions">
              <YlfButton variant="secondary" size="sm" @click="downloadTakeAudio(take)">
                <Download :size="14" />下载音频
              </YlfButton>
              <YlfButton variant="secondary" size="sm" @click="downloadTakeMetadata(take)">
                导出元信息
              </YlfButton>
            </div>
          </div>
          <audio v-if="audioUrls.get(take.id)" controls :src="audioUrls.get(take.id)" class="legacy-audio" />
        </li>
      </ul>
    </section>

    <section v-else-if="!campaignExists && otherTakes.length" class="legacy-section">
      <h2>未直接匹配到该编号的缓存</h2>
      <p class="legacy-meta">
        当前浏览器中仍有 {{ otherTakes.length }} 条历史本地录音缓存，可展开检查并下载。
      </p>
      <YlfButton variant="secondary" size="sm" @click="showAllCached = true">
        查看全部浏览器缓存录音（{{ otherTakes.length }} 条）
      </YlfButton>
    </section>

    <section v-if="matchingDrafts.length" class="legacy-section">
      <h2>未完成分片草稿（只读恢复）</h2>
      <ul class="legacy-list">
        <li v-for="draft in matchingDrafts" :key="draft.id" class="legacy-card">
          <div class="legacy-card-head">
            <div>
              <strong>{{ draft.source.label }}</strong>
              <p class="legacy-meta">
                草稿 {{ draft.id }} · 已录 {{ formatDuration(draft.durationMs) }} · {{ draft.recordedAt }}
              </p>
            </div>
            <YlfButton
              variant="secondary"
              size="sm"
              :disabled="recoveringId === draft.id"
              @click="recoverDraftCopy(draft)"
            >
              <RotateCcw :size="14" />{{ recoveringId === draft.id ? '正在恢复…' : '恢复副本试听与下载' }}
            </YlfButton>
          </div>
        </li>
      </ul>
    </section>

    <p v-if="cacheReadComplete && !visibleTakes.length && !matchingDrafts.length && !otherTakes.length" class="legacy-meta">
      当前浏览器和地址下没有可恢复的本地缓存录音或分片草稿。
    </p>
  </main>
</template>

<style scoped>
.legacy-recovery { max-width: 960px; margin: 0 auto; padding: 28px 0 64px; display: grid; gap: 24px; color: var(--ylf-c-text); }
.legacy-nav { display: flex; align-items: center; gap: 16px; font-size: 12px; color: var(--ylf-c-text-2); }
.legacy-back { display: inline-flex; align-items: center; gap: 6px; color: var(--interactive); text-decoration: none; }
.legacy-header { display: grid; gap: 12px; padding: 20px; border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius); }
.legacy-header h1 { font-size: 22px; margin: 0; }
.legacy-header p, .legacy-meta { font-size: 13px; line-height: 1.7; color: var(--ylf-c-text-2); margin: 0; }
.legacy-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 4px; }
.legacy-link-primary, .legacy-link-secondary { display: inline-flex; align-items: center; padding: 7px 12px; border-radius: 6px; font-size: 13px; text-decoration: none; }
.legacy-link-primary { background: var(--interactive); color: var(--on-interactive, #fff); }
.legacy-link-secondary { border: 1px solid var(--ylf-c-border); color: var(--ylf-c-text); }
.legacy-alert { padding: 12px 14px; border: 1px solid var(--danger, #d14343); border-radius: 6px; font-size: 13px; color: var(--danger, #d14343); margin: 0; }
.legacy-status { padding: 12px 14px; border: 1px solid var(--ylf-c-border); border-radius: 6px; font-size: 13px; margin: 0; }
.legacy-section { display: grid; gap: 12px; }
.legacy-section h2 { font-size: 16px; margin: 0; }
.legacy-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
.legacy-card { padding: 14px 16px; border: 1px solid var(--ylf-c-border); border-radius: var(--ylf-radius); display: grid; gap: 10px; }
.legacy-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.legacy-card-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.legacy-audio { width: 100%; }
</style>
