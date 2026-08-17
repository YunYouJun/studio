<script setup lang="ts">
import type { AssetReference, Campaign, PlatformId, PublicationFormat, PublicationMarkdownSource } from '@yunyoujun/studio-core'
import type { BlogMarkdownImport } from '../../../shared/blog-markdown-source'
import { FileText, Save } from '@lucide/vue'
import { isSocialDynamicPlatform } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, shallowRef, watch } from '#imports'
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

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const open = defineModel<boolean>('open', { required: true })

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

watch([open, publication], ([isOpen, current]) => {
  if (!isOpen)
    return
  title.value = current?.pack?.title ?? ''
  body.value = current?.pack?.body ?? ''
  summary.value = current?.pack?.summary ?? ''
  coverText.value = current?.pack?.coverText ?? ''
  coverProjectRef.value = current?.pack?.coverProjectRef ?? ''
  ctaText.value = current?.pack?.ctaText ?? ''
  ctaUrl.value = current?.pack?.ctaUrl ?? ''
  format.value = current?.pack?.format ?? (isSocialDynamic.value ? 'dynamic' : '')
  artifactRef.value = current?.pack?.artifactRef ?? ''
  source.value = current?.pack?.source
  tags.value = current?.pack?.tags.join(', ') ?? ''
  assetIds.value = current?.pack?.assetIds ?? []
}, { immediate: true })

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

async function submit(): Promise<void> {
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
      tags: tags.value.split(',').map(tag => tag.trim()).filter(Boolean),
      title: title.value,
    },
    method: 'PUT',
  }))
  if (!result)
    return

  open.value = false
  emit('saved')
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="publication-pack-dialog">
      <DialogHeader>
        <span class="dialog-signal"><FileText :size="17" /></span>
        <DialogTitle>准备 <PlatformLabel :platform="props.platform" /> 发布包</DialogTitle>
        <DialogDescription>{{ PLATFORM_PACK_HINTS[props.platform] }} 保存会替换当前草稿并生成 SHA-256，不单独保留编辑历史；明确归档后才进入审批。</DialogDescription>
      </DialogHeader>

      <form class="studio-form publication-pack-form" @submit.prevent="submit">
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

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="open = false">
            取消
          </Button>
          <Button type="submit" :disabled="pending || (requiresFormat && !format) || !assetRequirementMet">
            <Save :size="16" />{{ pending ? '正在固定内容' : '保存并请求审批' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
