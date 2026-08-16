<script setup lang="ts">
import type { Campaign, Publication } from '@yunyoujun/studio-core'
import type { PublicationAdapterAvailability, PublicationDispatchApiResult } from '../../../shared/publication-adapters'
import { ExternalLink, Send, ShieldCheck, TriangleAlert } from '@lucide/vue'
import { buildXPublicationText, countXWeightedCharacters } from '@yunyoujun/studio-core'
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

interface Props {
  adapter: PublicationAdapterAvailability
  campaign: Campaign
  publication: Publication
}

interface Emits {
  saved: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const open = defineModel<boolean>('open', { required: true })
const confirmed = shallowRef(false)
const result = shallowRef<PublicationDispatchApiResult>()
const { errorMessage, pending, run } = useWorkbenchMutation()

const postText = computed(() => props.publication.pack ? buildXPublicationText(props.publication.pack) : '')
const weightedCharacters = computed(() => countXWeightedCharacters(postText.value))
const pinnedAssets = computed(() => props.publication.pack?.assetIds.map((assetId) => {
  return props.campaign.assets.find(asset => asset.assetId === assetId)
}) ?? [])
const canDispatch = computed(() => props.adapter.configured
  && props.publication.status === 'ready'
  && Boolean(props.publication.pack)
  && weightedCharacters.value > 0
  && weightedCharacters.value <= 280)

watch(open, (isOpen) => {
  if (!isOpen)
    return
  confirmed.value = false
  result.value = undefined
})

async function dispatch(): Promise<void> {
  if (!canDispatch.value || !confirmed.value)
    return
  const response = await run(() => $fetch<PublicationDispatchApiResult>(
    `/api/campaigns/${props.campaign.id}/publications/x/dispatch`,
    {
      body: {
        confirmation: 'publish-approved-x-pack',
        expectedRevision: props.campaign.revision,
      },
      method: 'POST',
    },
  ))
  if (!response)
    return
  result.value = response
  emit('saved')
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="publication-dispatch-dialog">
      <DialogHeader>
        <span class="dialog-signal"><Send :size="17" /></span>
        <DialogTitle>最终确认并发布到 X</DialogTitle>
        <DialogDescription>这一步会同时固定批准快照并启动 X Adapter。成功才解锁 B 站；失败或结果未知都会停在 X。</DialogDescription>
      </DialogHeader>

      <div class="dispatch-review">
        <section class="dispatch-post-preview">
          <div class="dispatch-post-meta">
            <strong>@YunYouJun</strong>
            <span>{{ weightedCharacters }} / 280</span>
          </div>
          <p>{{ postText }}</p>
        </section>

        <dl class="dispatch-audit-grid">
          <div><dt>PACK</dt><dd>{{ props.publication.pack?.contentHash.slice(0, 12) }}</dd></div>
          <div><dt>SOURCE</dt><dd>REV {{ props.publication.pack?.sourceRevision }}</dd></div>
          <div><dt>CAMPAIGN</dt><dd>REV {{ props.campaign.revision }}</dd></div>
          <div><dt>ADAPTER</dt><dd>{{ props.adapter.configured ? 'READY' : 'BLOCKED' }}</dd></div>
        </dl>

        <div v-if="pinnedAssets.length" class="dispatch-assets">
          <strong>批准素材</strong>
          <span v-for="asset in pinnedAssets" :key="asset?.assetId">
            {{ asset?.label }} · {{ asset?.sha256?.slice(0, 12) }}…
          </span>
        </div>

        <div class="dispatch-adapter-status" :data-ready="props.adapter.configured">
          <ShieldCheck v-if="props.adapter.configured" :size="17" />
          <TriangleAlert v-else :size="17" />
          <p><strong>{{ props.adapter.configured ? 'Adapter 已就绪' : 'Adapter 尚未就绪' }}</strong>{{ props.adapter.detail }}</p>
        </div>

        <label v-if="!result" class="dispatch-confirmation">
          <Checkbox v-model="confirmed" :disabled="!canDispatch || pending" />
          <span>我已核对正文、标签、素材哈希与 source revision，并确认现在发布这条 X 帖子。</span>
        </label>

        <div v-if="result" class="dispatch-result" :data-outcome="result.outcome">
          <strong>{{ result.outcome === 'published' ? '发布成功' : result.outcome === 'unknown' ? '结果待核对' : '发布失败' }}</strong>
          <p>{{ result.detail }}</p>
          <a v-if="result.url" :href="result.url" rel="noreferrer" target="_blank">
            查看 X 帖子 <ExternalLink :size="14" />
          </a>
          <code>RECEIPT {{ result.receiptId }}</code>
        </div>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" @click="open = false">
          {{ result ? '完成' : '取消' }}
        </Button>
        <Button
          v-if="!result"
          type="button"
          :disabled="!canDispatch || !confirmed || pending"
          @click="dispatch"
        >
          <Send :size="16" />{{ pending ? '正在发布，请勿关闭' : '确认发布到 X' }}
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

@media (max-width: 640px) {
  .dispatch-audit-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
