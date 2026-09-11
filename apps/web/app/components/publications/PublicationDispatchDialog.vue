<script setup lang="ts">
import type { ArchiveExecutionLease, Campaign, Publication, StudioReceipt } from '@yunyoujun/studio-core'
import type {
  PublicationAdapterAvailability,
  PublicationBrowserHandoffApiResult,
  PublicationDispatchApiResult,
} from '../../../shared/publication-adapters'
import { Copy, Download, ExternalLink, FilePenLine, Send, ShieldCheck } from '@lucide/vue'
import { buildXPublicationText, countXWeightedCharacters, PLATFORM_LABELS, resolveBilibiliVideoUrl } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from '#imports'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Input } from '../ui/input'

interface Props {
  adapter: PublicationAdapterAvailability
  campaign: Campaign
  publication: Publication
}

interface Emits {
  edit: []
  saved: []
}

interface PublicationRecordResponse {
  campaign: Campaign
  receipt: StudioReceipt
}

type DispatchResult = PublicationBrowserHandoffApiResult | PublicationDispatchApiResult

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const open = defineModel<boolean>('open', { required: true })
const confirmed = shallowRef(false)
const publicationUrl = shallowRef('')
const result = shallowRef<DispatchResult>()
const copyStatus = shallowRef('')
const { errorMessage, pending, run } = useWorkbenchMutation()

const isBilibili = computed(() => props.publication.platform === 'bilibili')
const platformLabel = computed(() => PLATFORM_LABELS[props.publication.platform])
const postText = computed(() => props.publication.pack ? isBilibili.value ? props.publication.pack.body : buildXPublicationText(props.publication.pack) : '')
const weightedCharacters = computed(() => countXWeightedCharacters(postText.value))
const pinnedAssets = computed(() => props.publication.pack?.assetIds.map((assetId) => {
  return props.campaign.assets.find(asset => asset.assetId === assetId)
}) ?? [])
const browserMode = computed(() => props.adapter.browserHandoff
  && (!props.adapter.configured || Boolean(props.publication.dispatch?.attemptId.startsWith('browser-'))))
const handoff = computed(() => result.value?.outcome === 'handoff' ? result.value : undefined)
const completedResult = computed(() => result.value?.outcome === 'handoff' ? undefined : result.value)
const validPublicationUrl = computed(() => isBilibili.value ? Boolean(resolveBilibiliVideoUrl(publicationUrl.value.trim())) : isXStatusUrl(publicationUrl.value))
const canDispatch = computed(() => (props.adapter.configured || props.adapter.browserHandoff)
  && props.publication.status === 'ready'
  && Boolean(props.publication.pack)
  && weightedCharacters.value > 0
  && (isBilibili.value || weightedCharacters.value <= 280))

watch(open, (isOpen) => {
  if (!isOpen)
    return
  confirmed.value = false
  copyStatus.value = ''
  publicationUrl.value = ''
  const dispatch = props.publication.dispatch
  result.value = props.publication.status === 'publishing' && browserMode.value && dispatch
    ? {
        assets: pinnedAssets.value.flatMap(asset => asset?.sha256 ? [{ assetId: asset.assetId, downloadUrl: `/api/drive/items/${encodeURIComponent(asset.assetId)}/download`, label: asset.label, sha256: asset.sha256 }] : []),
        attemptId: dispatch.attemptId,
        campaignRevision: props.campaign.revision,
        detail: '恢复已有投稿记录；先核对稿件管理与公开页面，不要再次上传或重复提交。',
        outcome: 'handoff',
        postText: postText.value,
        receiptId: '',
        targetUrl: isBilibili.value ? 'https://member.bilibili.com/platform/upload-manager/article' : 'https://x.com',
      }
    : undefined
})

async function dispatch(): Promise<void> {
  if (!canDispatch.value || !confirmed.value)
    return
  const popup = browserMode.value ? window.open('about:blank', '_blank') : null
  if (popup)
    popup.opener = null
  const endpoint = browserMode.value ? 'handoff' : 'dispatch'
  const authorization = await run(() => $fetch<{ archiveId: string, lease: ArchiveExecutionLease }>(
    `/api/campaigns/${props.campaign.id}/publications/${props.publication.platform}/lease`,
    { method: 'POST' },
  ))
  if (!authorization) {
    popup?.close()
    return
  }
  const response = await run(() => $fetch<DispatchResult>(
    `/api/campaigns/${props.campaign.id}/publications/${props.publication.platform}/${endpoint}`,
    {
      body: {
        confirmation: browserMode.value
          ? `publish-approved-${props.publication.platform}-browser-handoff`
          : 'publish-approved-x-pack',
        expectedRevision: props.campaign.revision,
        leaseId: authorization.lease.leaseId,
      },
      method: 'POST',
    },
  ))
  if (!response) {
    popup?.close()
    return
  }
  result.value = response
  if (response.outcome === 'handoff') {
    if (popup)
      popup.location.href = response.targetUrl
    await copyPostText(response.postText)
  }
  emit('saved')
}

function editPack(): void {
  open.value = false
  emit('edit')
}

function openHandoffTarget(): void {
  if (handoff.value)
    window.open(handoff.value.targetUrl, '_blank', 'noopener,noreferrer')
}

async function copyPostText(value = postText.value): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    copyStatus.value = '正文已复制'
  }
  catch {
    copyStatus.value = '浏览器未授权自动复制，请手动选取上方正文'
  }
}

async function recordBrowserPublication(): Promise<void> {
  const currentHandoff = handoff.value
  if (!currentHandoff || !validPublicationUrl.value)
    return
  const url = publicationUrl.value.trim()
  const contentId = isBilibili.value ? resolveBilibiliVideoUrl(url)?.contentId : extractXStatusId(url)
  const response = await run(() => $fetch<PublicationRecordResponse>(
    `/api/campaigns/${props.campaign.id}/publications/${props.publication.platform}`,
    {
      body: {
        ...(contentId ? { contentId } : {}),
        expectedRevision: currentHandoff.campaignRevision,
        publishedAt: new Date().toISOString(),
        url,
      },
      method: 'PATCH',
    },
  ))
  if (!response)
    return
  result.value = {
    campaignRevision: response.campaign.revision,
    detail: response.receipt.summary,
    outcome: 'published',
    receiptId: response.receipt.id,
    url,
  }
  emit('saved')
}

function extractXStatusId(value: string): string | undefined {
  return value.trim().match(/^https:\/\/(?:www\.)?(?:x|twitter)\.com\/\w{1,15}\/status\/(\d+)(?:[/?#]|$)/iu)?.[1]
}

function isXStatusUrl(value: string): boolean {
  return Boolean(extractXStatusId(value))
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="publication-dispatch-dialog">
      <DialogHeader>
        <span class="dialog-signal"><Send :size="17" /></span>
        <DialogTitle>最终确认并{{ browserMode ? '接力发布' : `发布到 ${platformLabel}` }}</DialogTitle>
        <DialogDescription>{{ browserMode ? '打开平台投稿页并固定本次内容。上传成功或审核中不等于已发布，请在内容公开可访问后登记链接。' : '这一步会同时固定批准快照并启动 X API Adapter。成功才解锁后续平台。' }}</DialogDescription>
      </DialogHeader>

      <div class="dispatch-review">
        <section class="dispatch-post-preview">
          <div class="dispatch-post-meta">
            <strong>{{ platformLabel }}</strong>
            <span v-if="!isBilibili">{{ weightedCharacters }} / 280</span>
          </div>
          <h3 v-if="isBilibili">
            {{ props.publication.pack?.title }}
          </h3>
          <p>{{ postText }}</p>
          <small v-if="isBilibili">{{ props.publication.pack?.tags.join(' · ') }}</small>
        </section>

        <dl class="dispatch-audit-grid">
          <div><dt>PACK</dt><dd>{{ props.publication.pack?.contentHash.slice(0, 12) }}</dd></div>
          <div><dt>SOURCE</dt><dd>REV {{ props.publication.pack?.sourceRevision }}</dd></div>
          <div><dt>CAMPAIGN</dt><dd>REV {{ props.campaign.revision }}</dd></div>
          <div><dt>ADAPTER</dt><dd>{{ props.adapter.configured ? 'API' : 'BROWSER' }}</dd></div>
        </dl>

        <div v-if="pinnedAssets.length" class="dispatch-assets">
          <strong>批准素材</strong>
          <span v-for="asset in pinnedAssets" :key="asset?.assetId">
            {{ asset?.label }} · {{ asset?.sha256?.slice(0, 12) }}…
          </span>
        </div>

        <div class="dispatch-adapter-status" :data-ready="props.adapter.configured || props.adapter.browserHandoff">
          <ShieldCheck :size="17" />
          <p><strong>{{ props.adapter.configured ? 'API Adapter 已就绪' : '浏览器接力已就绪' }}</strong>{{ props.adapter.detail }}</p>
        </div>

        <label v-if="!result" class="dispatch-confirmation">
          <Checkbox v-model="confirmed" :disabled="!canDispatch || pending" />
          <span>我已核对投稿内容与素材，并确认现在启动{{ platformLabel }}发布流程。</span>
        </label>

        <div v-if="handoff" class="dispatch-handoff">
          <div class="dispatch-result" data-outcome="handoff">
            <strong>投稿流程已启动，等待公开链接</strong>
            <p>{{ handoff.detail }}</p>
            <code>ATTEMPT {{ handoff.attemptId }}</code>
          </div>

          <div class="dispatch-handoff-actions">
            <Button type="button" size="sm" @click="openHandoffTarget">
              <ExternalLink :size="15" />打开投稿页面
            </Button>
            <Button type="button" size="sm" variant="outline" @click="copyPostText()">
              <Copy :size="15" />复制正文
            </Button>
            <small>{{ copyStatus }}</small>
          </div>

          <div class="dispatch-downloads">
            <strong>本次投稿素材</strong>
            <a v-for="(asset, index) in handoff.assets" :key="asset.assetId" :href="asset.downloadUrl" rel="noreferrer" target="_blank">
              <Download :size="14" />{{ index + 1 }}. {{ asset.label }}<code>{{ asset.sha256.slice(0, 12) }}…</code>
            </a>
          </div>

          <form class="dispatch-url-form" @submit.prevent="recordBrowserPublication">
            <label>
              <span>{{ isBilibili ? '审核通过后的公开视频 URL' : '帖子 URL' }}</span>
              <Input v-model="publicationUrl" type="url" required :placeholder="isBilibili ? 'https://www.bilibili.com/video/BV…' : 'https://x.com/YunYouJun/status/…'" />
            </label>
            <Button type="submit" :disabled="!validPublicationUrl || pending">
              <ShieldCheck :size="15" />{{ pending ? '正在写回' : '写回 URL 并完成' }}
            </Button>
          </form>
        </div>

        <div v-else-if="completedResult" class="dispatch-result" :data-outcome="completedResult.outcome">
          <strong>{{ completedResult.outcome === 'published' ? '发布成功' : completedResult.outcome === 'unknown' ? '结果待核对' : '发布失败' }}</strong>
          <p>{{ completedResult.detail }}</p>
          <a v-if="completedResult.url" :href="completedResult.url" rel="noreferrer" target="_blank">
            查看发布内容 <ExternalLink :size="14" />
          </a>
          <code>RECEIPT {{ completedResult.receiptId }}</code>
        </div>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
      </div>

      <DialogFooter>
        <Button v-if="!result" type="button" variant="outline" @click="editPack">
          <FilePenLine :size="16" />快速编辑
        </Button>
        <Button type="button" variant="ghost" @click="open = false">
          {{ handoff ? '关闭（保持等待）' : result ? '完成' : '取消' }}
        </Button>
        <Button
          v-if="!result"
          type="button"
          :disabled="!canDispatch || !confirmed || pending"
          @click="dispatch"
        >
          <Send :size="16" />{{ pending ? '正在固定批准' : browserMode ? '确认并打开投稿页' : '确认发布到 X' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.publication-dispatch-dialog {
  width: min(720px, calc(100vw - 32px));
}

.dispatch-review {
  display: grid;
  gap: 12px;
  max-height: min(68vh, 760px);
  overflow: auto;
  padding-right: 4px;
}

.dispatch-post-preview {
  padding: 18px;
  border: 1px solid color-mix(in srgb, var(--line-strong) 72%, transparent);
  border-radius: 16px;
  color: #16181c;
  background: #fff;
}

.dispatch-post-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  color: #536471;
  font-size: 0.75rem;
}

.dispatch-post-preview p {
  margin: 14px 0 0;
  font-size: 0.88rem;
  line-height: 1.7;
  white-space: pre-wrap;
}

.dispatch-audit-grid {
  display: grid;
  gap: 8px;
  margin: 0;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.dispatch-audit-grid > div,
.dispatch-assets,
.dispatch-adapter-status,
.dispatch-result {
  padding: 11px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface-raised) 78%, transparent);
}

.dispatch-audit-grid dt,
.dispatch-audit-grid dd {
  margin: 0;
}

.dispatch-audit-grid dt {
  color: var(--ink-soft);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.56rem;
  letter-spacing: 0.08em;
}

.dispatch-audit-grid dd {
  margin-top: 4px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.68rem;
}

.dispatch-assets {
  display: grid;
  gap: 4px;
}

.dispatch-assets span {
  color: var(--ink-soft);
  font-size: 0.72rem;
}

.dispatch-adapter-status {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  color: var(--warning);
}

.dispatch-adapter-status[data-ready="true"] {
  color: var(--signal);
}

.dispatch-adapter-status p,
.dispatch-result p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.74rem;
  line-height: 1.55;
}

.dispatch-adapter-status strong {
  display: block;
  color: var(--ink);
}

.dispatch-confirmation {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--selection-background) 70%, transparent);
  font-size: 0.78rem;
  line-height: 1.55;
}

.dispatch-result {
  display: grid;
  gap: 6px;
}

.dispatch-result a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--signal);
}

.dispatch-result code {
  color: var(--ink-soft);
  font-size: 0.62rem;
}

.dispatch-handoff {
  display: grid;
  gap: 10px;
}

.dispatch-handoff-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dispatch-handoff-actions small {
  color: var(--ink-soft);
  font-size: 0.68rem;
}

.dispatch-downloads {
  display: grid;
  gap: 6px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface-raised) 78%, transparent);
}

.dispatch-downloads a {
  display: grid;
  align-items: center;
  gap: 7px;
  color: var(--ink);
  font-size: 0.72rem;
  grid-template-columns: auto 1fr auto;
}

.dispatch-downloads code {
  color: var(--ink-soft);
  font-size: 0.6rem;
}

.dispatch-url-form {
  display: grid;
  align-items: end;
  gap: 10px;
  grid-template-columns: minmax(0, 1fr) auto;
}

.dispatch-url-form label {
  display: grid;
  gap: 6px;
  color: var(--ink-soft);
  font-size: 0.7rem;
}

@media (max-width: 640px) {
  .dispatch-audit-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dispatch-url-form {
    grid-template-columns: 1fr;
  }
}
</style>
