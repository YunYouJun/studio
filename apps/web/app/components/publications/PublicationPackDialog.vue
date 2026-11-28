<script setup lang="ts">
import type { AssetReference, Campaign, PlatformId, PublicationFormat, PublicationMarkdownSource } from '@yunyoujun/studio-core'
import type { BlogMarkdownImport } from '../../../shared/blog-markdown-source'
import { FileText, RotateCcw, Save } from '@lucide/vue'
import { getCampaignSourceRevision, isSocialDynamicPlatform } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from 'vue'
import { useStudioUser } from '../../composables/useStudioUser'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import { PLATFORM_PACK_HINTS } from '../../constants/platforms'
import PlatformLabel from '../PlatformLabel.vue'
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
import { Textarea } from '../ui/textarea'
import PublicationMarkdownSourcePanel from './PublicationMarkdownSourcePanel.vue'

interface Props {
  campaign: Campaign
  platform: PlatformId
}

interface Emits {
  saved: []
}

interface PackDraftPayload {
  artifactRef: string
  assetIds: string[]
  baseCampaignRevision: number
  basePackHash: string
  body: string
  coverProjectRef: string
  coverText: string
  ctaText: string
  ctaUrl: string
  format: PublicationFormat | ''
  source?: PublicationMarkdownSource
  sourceRevision: number
  summary: string
  tags: string
  title: string
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const open = defineModel<boolean>('open', { required: true })
const { user } = useStudioUser()

const title = shallowRef('')
const body = shallowRef('')
const summary = shallowRef('')
const coverText = shallowRef('')
const coverProjectRef = shallowRef('')
const ctaText = shallowRef('')
const ctaUrl = shallowRef('')
const format = shallowRef<PublicationFormat | ''>('')
const artifactRef = shallowRef('')
const source = shallowRef<PublicationMarkdownSource>()
const tags = shallowRef('')
const assetIds = shallowRef<string[]>([])
const initialSnapshot = shallowRef('')
const dirtyConfirmPending = shallowRef(false)
const restoredDraftNotice = shallowRef(false)
const conflictingDraft = shallowRef<PackDraftPayload>()
const validationError = shallowRef('')
const { errorMessage, pending, run } = useWorkbenchMutation()

const publication = computed(() => props.campaign.publications.find(candidate => candidate.platform === props.platform))
const isBilibili = computed(() => props.platform === 'bilibili')
const isSocialDynamic = computed(() => isSocialDynamicPlatform(props.platform))
const isXiaohongshu = computed(() => props.platform === 'xiaohongshu')
const isWechatOfficial = computed(() => props.platform === 'wechat_official')
const requiresFormat = computed(() => isBilibili.value || isSocialDynamic.value || isXiaohongshu.value)
const requiresAssets = computed(() => isBilibili.value || isSocialDynamic.value || isXiaohongshu.value)
const usesOrderedMedia = computed(() => isSocialDynamic.value || isXiaohongshu.value || (isBilibili.value && format.value === 'dynamic'))
const assetRequirementMet = computed(() => !requiresAssets.value || assetIds.value.length > 0)
const draftOwnerUid = computed(() => user.value?.uid ?? '')
const draftStorageKey = computed(() => (draftOwnerUid.value
  ? `studio-pack-draft:${draftOwnerUid.value}:${props.campaign.id}:${props.platform}`
  : ''))
const currentSourceRevision = computed(() => getCampaignSourceRevision(props.campaign))
const currentPackHash = computed(() => publication.value?.pack?.contentHash ?? '')

function serializeForm(): string {
  return JSON.stringify({
    artifactRef: artifactRef.value,
    assetIds: assetIds.value,
    body: body.value,
    coverProjectRef: coverProjectRef.value,
    coverText: coverText.value,
    ctaText: ctaText.value,
    ctaUrl: ctaUrl.value,
    format: format.value,
    source: source.value,
    summary: summary.value,
    tags: tags.value,
    title: title.value,
  })
}

const isDirty = computed(() => Boolean(initialSnapshot.value) && serializeForm() !== initialSnapshot.value)

function loadFromServer(): void {
  const current = publication.value
  title.value = current?.pack?.title ?? ''
  body.value = current?.pack?.body ?? ''
  summary.value = current?.pack?.summary ?? ''
  coverText.value = current?.pack?.coverText ?? ''
  coverProjectRef.value = current?.pack?.coverProjectRef ?? ''
  ctaText.value = current?.pack?.ctaText ?? ''
  ctaUrl.value = current?.pack?.ctaUrl ?? ''
  format.value = current?.pack?.format ?? (isSocialDynamic.value ? 'dynamic' : '')
  artifactRef.value = current?.pack?.artifactRef ?? ''
  source.value = current?.pack?.source ? { ...current.pack.source } : undefined
  tags.value = current?.pack?.tags.join(', ') ?? ''
  assetIds.value = current?.pack?.assetIds ? [...current.pack.assetIds] : []
  initialSnapshot.value = serializeForm()
  validationError.value = ''
  dirtyConfirmPending.value = false
  restoredDraftNotice.value = false
  conflictingDraft.value = undefined
}

function clearSavedDraft(key = draftStorageKey.value): void {
  if (typeof window === 'undefined' || !key)
    return
  try {
    window.sessionStorage.removeItem(key)
  }
  catch {}
}

function applyDraft(draft: Partial<PackDraftPayload>): void {
  title.value = draft.title ?? title.value
  body.value = draft.body ?? body.value
  summary.value = draft.summary ?? summary.value
  coverText.value = draft.coverText ?? coverText.value
  coverProjectRef.value = draft.coverProjectRef ?? coverProjectRef.value
  ctaText.value = draft.ctaText ?? ctaText.value
  ctaUrl.value = draft.ctaUrl ?? ctaUrl.value
  format.value = draft.format ?? format.value
  artifactRef.value = draft.artifactRef ?? artifactRef.value
  source.value = draft.source ? { ...draft.source } : undefined
  tags.value = draft.tags ?? tags.value
  assetIds.value = Array.isArray(draft.assetIds) ? draft.assetIds : assetIds.value
}

function restoreServerVersion(): void {
  clearSavedDraft()
  loadFromServer()
}

function applyConflictingDraft(): void {
  if (!conflictingDraft.value)
    return
  applyDraft(conflictingDraft.value)
  conflictingDraft.value = undefined
  restoredDraftNotice.value = serializeForm() !== initialSnapshot.value
}

function dismissConflictingDraft(): void {
  conflictingDraft.value = undefined
  clearSavedDraft()
  persistDraftIfDirty()
}

function tryRestoreDraftForOpen(): void {
  if (typeof window === 'undefined' || !draftStorageKey.value)
    return
  try {
    const raw = window.sessionStorage.getItem(draftStorageKey.value)
    if (!raw)
      return
    const draft = JSON.parse(raw) as Partial<PackDraftPayload>
    const sourceRevisionMatches = draft.sourceRevision === currentSourceRevision.value
    const baseRevisionMatches = draft.baseCampaignRevision === props.campaign.revision
    const basePackMatches = (draft.basePackHash ?? '') === currentPackHash.value
    if (!sourceRevisionMatches || !baseRevisionMatches || !basePackMatches) {
      conflictingDraft.value = draft as PackDraftPayload
      return
    }
    applyDraft(draft)
    restoredDraftNotice.value = serializeForm() !== initialSnapshot.value
  }
  catch {}
}

watch([open, publication], ([isOpen]) => {
  if (!isOpen) {
    dirtyConfirmPending.value = false
    conflictingDraft.value = undefined
    validationError.value = ''
    return
  }
  loadFromServer()
  tryRestoreDraftForOpen()
}, { immediate: true })

// Wait for authenticated UID before attempting restoration when session hydrates asynchronously.
watch(draftOwnerUid, (uid, previousUid) => {
  if (open.value && uid && !previousUid && !isDirty.value && !conflictingDraft.value)
    tryRestoreDraftForOpen()
})

function persistDraftIfDirty(): void {
  if (!open.value || typeof window === 'undefined' || !draftStorageKey.value || conflictingDraft.value)
    return
  if (!isDirty.value) {
    clearSavedDraft()
    return
  }
  try {
    const payload: PackDraftPayload = {
      artifactRef: artifactRef.value,
      assetIds: assetIds.value,
      baseCampaignRevision: props.campaign.revision,
      basePackHash: currentPackHash.value,
      body: body.value,
      coverProjectRef: coverProjectRef.value,
      coverText: coverText.value,
      ctaText: ctaText.value,
      ctaUrl: ctaUrl.value,
      format: format.value,
      ...(source.value ? { source: source.value } : {}),
      sourceRevision: currentSourceRevision.value,
      summary: summary.value,
      tags: tags.value,
      title: title.value,
    }
    window.sessionStorage.setItem(draftStorageKey.value, JSON.stringify(payload))
  }
  catch {}
}

watch(
  [title, body, summary, coverText, coverProjectRef, ctaText, ctaUrl, format, artifactRef, source, tags, assetIds],
  () => {
    validationError.value = ''
    persistDraftIfDirty()
  },
  { deep: false },
)

function setAsset(assetId: string, enabled: boolean): void {
  if (enabled && !assetIds.value.includes(assetId))
    assetIds.value = [...assetIds.value, assetId]
  if (!enabled)
    assetIds.value = assetIds.value.filter(candidate => candidate !== assetId)
}

function isAssetCompatible(asset: AssetReference): boolean {
  if ((!isBilibili.value && !isSocialDynamic.value) || !format.value)
    return true
  if (format.value === 'dynamic')
    return asset.kind === 'cover' || asset.kind === 'image'
  if (format.value === 'video')
    return asset.kind === 'cover' || asset.kind === 'video'
  return false
}

function selectedAssetOrder(assetId: string): number | undefined {
  const index = assetIds.value.indexOf(assetId)
  return index === -1 ? undefined : index + 1
}

watch(format, () => {
  if ((!isBilibili.value && !isSocialDynamic.value) || !format.value)
    return
  assetIds.value = assetIds.value.filter((assetId) => {
    const asset = props.campaign.assets.find(candidate => candidate.assetId === assetId)
    return asset ? isAssetCompatible(asset) : false
  })
})

function applyMarkdownImport(value: BlogMarkdownImport): void {
  artifactRef.value = value.artifactRef
  body.value = value.body
  source.value = value.source
  summary.value = value.summary
  tags.value = value.tags.join(', ')
  title.value = value.title
}

function clearMarkdownSource(): void {
  artifactRef.value = ''
  source.value = undefined
}

function requestClose(): void {
  if (pending.value)
    return
  if (isDirty.value) {
    dirtyConfirmPending.value = true
    return
  }
  open.value = false
}

function handleOpenUpdate(nextOpen: boolean): void {
  if (!nextOpen) {
    requestClose()
    return
  }
  open.value = true
}

function handleCloseAttempt(event: Event): void {
  if (pending.value || isDirty.value) {
    event.preventDefault()
    if (!pending.value && isDirty.value)
      dirtyConfirmPending.value = true
  }
}

function discardAndClose(): void {
  clearSavedDraft()
  dirtyConfirmPending.value = false
  open.value = false
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  }
  catch {
    return false
  }
}

function isAllowedCoverRef(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'drive:'
  }
  catch {
    return false
  }
}

async function submit(): Promise<void> {
  validationError.value = ''
  const parsedTags = tags.value.split(',').map(tag => tag.trim()).filter(Boolean)
  if (!title.value.trim()) {
    validationError.value = '请填写标题 / Hook。'
    return
  }
  if (!body.value.trim()) {
    validationError.value = '请填写正文 / Caption。'
    return
  }
  if (!summary.value.trim()) {
    validationError.value = `请填写${isWechatOfficial.value ? '分享摘要' : '审批摘要'}。`
    return
  }
  if (requiresFormat.value && !format.value) {
    validationError.value = '请先选择发布形式（图文动态 / 视频投稿 / 笔记）。'
    return
  }
  if (isXiaohongshu.value) {
    if (!coverText.value.trim()) {
      validationError.value = '小红书发布包必须填写封面文案。'
      return
    }
    if (!ctaText.value.trim()) {
      validationError.value = '小红书发布包必须填写互动 CTA。'
      return
    }
    if (parsedTags.length === 0) {
      validationError.value = '小红书发布包至少需要填写一个标签。'
      return
    }
  }
  if (ctaUrl.value.trim() && !isHttpUrl(ctaUrl.value.trim())) {
    validationError.value = 'CTA URL 必须是以 http:// 或 https:// 开头的有效链接。'
    return
  }
  if (coverProjectRef.value.trim() && !isAllowedCoverRef(coverProjectRef.value.trim())) {
    validationError.value = '封面项目引用仅支持 http://、https:// 或 drive:// 链接。'
    return
  }
  if (!assetRequirementMet.value) {
    validationError.value = '当前平台至少需要勾选 1 项兼容且已固定 SHA-256 的素材。'
    return
  }

  if (conflictingDraft.value) {
    validationError.value = '请先处理上方的本地旧草稿冲突（选择丢弃旧草稿或强制载入），再保存发布包。'
    return
  }
  const result = await run(() => $fetch(`/api/campaigns/${props.campaign.id}/publications/${props.platform}/pack`, {
    body: {
      ...(artifactRef.value ? { artifactRef: artifactRef.value } : {}),
      assetIds: assetIds.value,
      body: body.value,
      ...(coverText.value ? { coverText: coverText.value } : {}),
      ...(coverProjectRef.value ? { coverProjectRef: coverProjectRef.value } : {}),
      ...(ctaText.value ? { ctaText: ctaText.value } : {}),
      ...(ctaUrl.value ? { ctaUrl: ctaUrl.value } : {}),
      expectedRevision: props.campaign.revision,
      ...(format.value ? { format: format.value } : {}),
      ...(source.value ? { source: source.value } : {}),
      summary: summary.value,
      tags: parsedTags,
      title: title.value,
    },
    method: 'PUT',
  }))
  if (!result)
    return

  clearSavedDraft()
  dirtyConfirmPending.value = false
  open.value = false
  emit('saved')
}
</script>

<template>
  <Dialog :open="open" @update:open="handleOpenUpdate">
    <DialogContent
      class="publication-pack-dialog"
      @escape-key-down="handleCloseAttempt"
      @pointer-down-outside="handleCloseAttempt"
    >
      <DialogHeader class="pack-dialog-header">
        <span class="dialog-signal"><FileText :size="17" /></span>
        <DialogTitle>准备 <PlatformLabel :platform="props.platform" /> 发布包</DialogTitle>
        <DialogDescription>{{ PLATFORM_PACK_HINTS[props.platform] }} 保存会替换当前草稿并生成 SHA-256，不单独保留编辑历史；明确归档后才进入审批。</DialogDescription>
      </DialogHeader>

      <div class="pack-dialog-body">
        <div v-if="conflictingDraft" class="pack-conflict-banner" role="alert">
          <span>检测到本地有未保存草稿（制作 REV {{ conflictingDraft.sourceRevision ?? '—' }} · 企划 REV {{ conflictingDraft.baseCampaignRevision ?? '—' }}），但当前内容版本或服务器端发布包已更新。直接载入旧草稿可能覆盖新版本修改。</span>
          <div class="pack-conflict-actions">
            <Button type="button" size="sm" variant="outline" @click="dismissConflictingDraft">
              丢弃旧草稿
            </Button>
            <Button type="button" size="sm" variant="warning" @click="applyConflictingDraft">
              强制载入旧草稿
            </Button>
          </div>
        </div>

        <div v-else-if="restoredDraftNotice" class="pack-draft-banner" role="status">
          <span>已自动恢复你上次未保存的草稿修改。</span>
          <Button type="button" size="sm" variant="outline" @click="restoreServerVersion">
            <RotateCcw :size="13" />恢复服务器版本
          </Button>
        </div>

        <form id="publication-pack-form" class="studio-form publication-pack-form" novalidate @submit.prevent="submit">
          <PublicationMarkdownSourcePanel
            v-if="isWechatOfficial"
            :source="source"
            @clear="clearMarkdownSource"
            @imported="applyMarkdownImport"
          />
          <label>
            <span>标题 / Hook</span>
            <Input v-model="title" required maxlength="240" />
          </label>
          <label>
            <span>正文 / Caption</span>
            <Textarea v-model="body" required :readonly="Boolean(source)" maxlength="120000" rows="8" />
            <small v-if="source">正文来自博客 Markdown；请在云栈编辑后刷新源稿。</small>
          </label>
          <label>
            <span>{{ isWechatOfficial ? '分享摘要' : '审批摘要' }}</span>
            <Textarea v-model="summary" required maxlength="600" rows="3" :placeholder="isWechatOfficial ? '默认读取 description，可在发布前单独调整' : '说明这版表达、素材与仍需确认的事项'" />
          </label>
          <div class="publication-pack-grid">
            <label v-if="requiresFormat">
              <span>发布形式</span>
              <select v-model="format" class="ui-select focus-ring" required>
                <option disabled value="">请选择</option>
                <template v-if="isXiaohongshu">
                  <option value="note">图文笔记</option>
                  <option value="video-note">视频笔记</option>
                </template>
                <template v-else-if="isSocialDynamic">
                  <option value="dynamic">图文动态</option>
                </template>
                <template v-else>
                  <option value="dynamic">图文动态</option>
                  <option value="video">视频投稿</option>
                </template>
              </select>
            </label>
            <label>
              <span>封面文案{{ isXiaohongshu ? '' : '（可选）' }}</span>
              <Input v-model="coverText" :required="isXiaohongshu" maxlength="160" />
            </label>
            <label>
              <span>封面项目引用（可选）</span>
              <Input v-model="coverProjectRef" maxlength="2048" placeholder="https://…/cover.json 或 drive://…" />
            </label>
            <label>
              <span>互动 CTA{{ isXiaohongshu ? '' : '（可选）' }}</span>
              <Input v-model="ctaText" :required="isXiaohongshu" maxlength="240" placeholder="例如：你最想先看到哪个功能？" />
            </label>
            <label>
              <span>CTA URL（可选）</span>
              <Input v-model="ctaUrl" type="url" />
            </label>
            <label>
              <span>标签，逗号分隔</span>
              <Input v-model="tags" :required="isXiaohongshu" placeholder="开源, CSS, Vue" />
            </label>
            <label>
              <span>外部产物引用（可选）</span>
              <Input v-model="artifactRef" placeholder="drive://... 或 receipt://..." />
            </label>
          </div>

          <fieldset class="pack-assets">
            <legend>绑定素材</legend>
            <p v-if="usesOrderedMedia && props.campaign.assets.length">
              按勾选顺序写入发布包；第 1 项作为{{ isBilibili || isSocialDynamic ? '动态首图' : '小红书首图或视频封面候选' }}。
            </p>
            <p v-if="requiresAssets && !props.campaign.assets.length">
              当前平台发布包至少需要一项已固定 SHA-256 的素材。
            </p>
            <p v-else-if="!props.campaign.assets.length">
              当前项目没有素材；纯文本平台可以继续保存。
            </p>
            <label v-for="asset in props.campaign.assets" :key="asset.assetId">
              <Checkbox
                :model-value="assetIds.includes(asset.assetId)"
                :disabled="!isAssetCompatible(asset)"
                @update:model-value="value => setAsset(asset.assetId, value === true)"
              />
              <span><template v-if="selectedAssetOrder(asset.assetId)">{{ selectedAssetOrder(asset.assetId) }}. </template>{{ asset.label }} · {{ asset.kind }}<template v-if="!isAssetCompatible(asset)"> · 当前形式不可用</template></span>
              <code>{{ asset.sha256?.slice(0, 12) }}…</code>
            </label>
          </fieldset>
        </form>
      </div>

      <div v-if="validationError || errorMessage" class="pack-dialog-errors">
        <p class="form-error" role="alert">
          {{ validationError || errorMessage }}
        </p>
      </div>

      <div v-if="dirtyConfirmPending" class="pack-dirty-confirm" role="alert">
        <span>当前草稿修改尚未保存，确定放弃修改并关闭？</span>
        <div>
          <Button type="button" size="sm" variant="outline" @click="dirtyConfirmPending = false">
            继续编辑
          </Button>
          <Button type="button" size="sm" variant="danger" @click="discardAndClose">
            放弃改动
          </Button>
        </div>
      </div>

      <DialogFooter class="pack-dialog-footer">
        <Button type="button" variant="ghost" :disabled="pending" @click="requestClose">
          取消
        </Button>
        <Button form="publication-pack-form" type="submit" :disabled="pending">
          <Save :size="16" />{{ pending ? '正在固定内容…' : '保存并请求审批' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
:global(.ui-dialog-content.publication-pack-dialog) {
  display: flex;
  flex-direction: column;
  width: min(780px, calc(100vw - 32px));
  max-height: calc(100dvh - 48px);
  gap: 0;
  padding: 0;
  overflow: hidden;
}

.pack-dialog-header {
  flex: none;
  padding: 24px 56px 18px 26px;
}

.pack-dialog-body {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 26px 20px;
}

.pack-dialog-body .publication-pack-form {
  max-height: none;
  overflow: visible;
  padding-right: 0;
}

.pack-draft-banner,
.pack-conflict-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
  padding: 10px 14px;
  border-radius: var(--radius-control);
  font-size: var(--text-xs);
}

.pack-draft-banner {
  border: 1px solid rgb(var(--interactive-rgb) / 0.35);
  background: var(--selection-background);
  color: var(--interactive-strong);
}

.pack-conflict-banner {
  border: 1px solid rgb(var(--warning-rgb) / 0.45);
  background: rgb(var(--warning-rgb) / 0.08);
  color: var(--warning);
}

.pack-conflict-actions {
  display: flex;
  gap: 8px;
}

.pack-dialog-errors {
  flex: none;
  padding: 10px 26px 0;
}

.pack-dirty-confirm {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 26px;
  border-top: 1px solid rgb(var(--warning-rgb) / 0.35);
  background: rgb(var(--warning-rgb) / 0.08);
  color: var(--warning);
  font-size: var(--text-xs);
}

.pack-dirty-confirm > div {
  display: flex;
  gap: 8px;
}

.pack-dialog-footer {
  flex: none;
  padding: 14px 26px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}
</style>
