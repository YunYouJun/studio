<script setup lang="ts">
import type { AssetReference, Campaign, Publication } from '@yunyoujun/studio-core'
import type { CSSProperties } from 'vue'
import { Check, Clipboard, Eye, Image as ImageIcon, Link2, MessageCircle, Repeat2, ShieldCheck } from '@lucide/vue'
import { buildXPublicationText, countXWeightedCharacters } from '@yunyoujun/studio-core'
import { computed, shallowRef, useTemplateRef, watch } from '#imports'
import { PLATFORM_PREVIEW_PRESETS } from '../../constants/platforms'
import PlatformLabel from '../PlatformLabel.vue'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import PublicationMarkdownArticle from './PublicationMarkdownArticle.vue'

interface Props {
  campaign: Campaign
  publication: Publication
}

interface PreviewAsset {
  assetId: string
  kind: AssetReference['kind'] | 'unknown'
  label: string
  sha256?: string
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const wechatArticle = useTemplateRef<HTMLElement>('wechatArticle')
const copyState = shallowRef<'copied' | 'error' | 'idle'>('idle')

const pack = computed(() => props.publication.pack)
const preset = computed(() => PLATFORM_PREVIEW_PRESETS[props.publication.platform])
const previewStyle = computed<CSSProperties>(() => ({
  '--preview-accent': preset.value.accent,
}))
const previewAssets = computed<PreviewAsset[]>(() => pack.value?.assetIds.map((assetId) => {
  const asset = props.campaign.assets.find(candidate => candidate.assetId === assetId)
  return asset ?? {
    assetId,
    kind: 'unknown',
    label: '素材引用待重新载入',
  }
}) ?? [])
const previewBody = computed(() => pack.value
  ? props.publication.platform === 'x' ? buildXPublicationText(pack.value) : pack.value.body
  : '')
const xWeightedCharacters = computed(() => props.publication.platform === 'x'
  ? countXWeightedCharacters(previewBody.value)
  : 0)
const isWechatOfficial = computed(() => props.publication.platform === 'wechat_official')
const safeCtaUrl = computed(() => {
  const value = pack.value?.ctaUrl?.trim()
  if (!value)
    return undefined
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : undefined
  }
  catch {
    return undefined
  }
})
const interactionLabels = computed(() => {
  if (props.publication.platform === 'github_release')
    return ['Assets', 'Reactions', 'Compare']
  if (props.publication.platform === 'v2ex')
    return ['收藏', '感谢', '回复']
  if (props.publication.platform === 'wechat_moments')
    return ['赞', '评论']
  return ['回复', '转发', '收藏']
})

watch([open, () => pack.value?.contentHash], () => {
  copyState.value = 'idle'
})

async function copyWechatArticle(): Promise<void> {
  const element = wechatArticle.value
  if (!element || !pack.value)
    return

  try {
    const html = element.innerHTML
    const plainText = pack.value.body
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      })])
    }
    else {
      const selection = window.getSelection()
      const range = document.createRange()
      range.selectNodeContents(element)
      selection?.removeAllRanges()
      selection?.addRange(range)
      document.execCommand('copy')
      selection?.removeAllRanges()
    }
    copyState.value = 'copied'
  }
  catch {
    copyState.value = 'error'
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="publication-preview-dialog">
      <DialogHeader>
        <span class="dialog-signal"><Eye :size="17" /></span>
        <DialogTitle><PlatformLabel :platform="props.publication.platform" /> 模拟预览</DialogTitle>
        <DialogDescription>使用当前不可变发布包生成，只用于人工审批前的构图与信息密度检查。</DialogDescription>
      </DialogHeader>

      <div v-if="pack" class="publication-preview-scroll">
        <section
          class="platform-preview-shell"
          :data-layout="preset.layout"
          :style="previewStyle"
        >
          <header class="platform-preview-chrome">
            <PlatformLabel :platform="props.publication.platform" />
            <span>{{ preset.chromeLabel }} · SIMULATED<template v-if="props.publication.platform === 'x'"> · {{ xWeightedCharacters }}/280</template></span>
          </header>

          <div v-if="preset.layout === 'vertical'" class="vertical-preview-frame">
            <div class="vertical-preview-media">
              <ImageIcon :size="34" />
              <strong>{{ previewAssets[0]?.label ?? '未绑定竖版素材' }}</strong>
              <small>{{ pack.format ?? 'video' }} · {{ previewAssets.length }} 项素材</small>
            </div>
            <div class="vertical-preview-copy">
              <span>@YunYouJun</span>
              <h3>{{ pack.title }}</h3>
              <p>{{ pack.body }}</p>
              <div class="platform-preview-tags">
                <span v-for="tag in pack.tags" :key="tag">#{{ tag }}</span>
              </div>
            </div>
          </div>

          <article v-else-if="preset.layout === 'article' || preset.layout === 'release'" class="article-preview-card">
            <div class="preview-author-row">
              <span class="preview-avatar">Y</span>
              <div><strong>YunYouJun</strong><small>刚刚 · 待人工批准</small></div>
            </div>
            <span v-if="preset.layout === 'release'" class="release-kicker">Latest release candidate</span>
            <h2 v-if="props.publication.platform !== 'x'">
              {{ pack.title }}
            </h2>
            <div v-if="isWechatOfficial" ref="wechatArticle" class="wechat-copy-article">
              <PublicationMarkdownArticle :markdown="pack.body" />
            </div>
            <p v-else class="preview-body-copy">
              {{ previewBody }}
            </p>
            <div v-if="previewAssets.length" class="article-asset-list">
              <span v-for="(asset, index) in previewAssets" :key="asset.assetId">
                {{ String(index + 1).padStart(2, '0') }} · {{ asset.label }} · {{ asset.kind }}
              </span>
            </div>
            <a v-if="safeCtaUrl && props.publication.platform !== 'x'" :href="safeCtaUrl" target="_blank" rel="noopener noreferrer" tabindex="-1">
              <Link2 :size="14" />{{ pack?.ctaText || safeCtaUrl }}
            </a>
          </article>

          <article v-else class="feed-preview-card">
            <div class="preview-author-row">
              <span class="preview-avatar">Y</span>
              <div><strong>云游君</strong><small>@YunYouJun · 刚刚</small></div>
            </div>
            <h2 v-if="props.publication.platform !== 'x'">
              {{ pack.title }}
            </h2>
            <p class="preview-body-copy">
              {{ previewBody }}
            </p>
            <div v-if="previewAssets.length" class="preview-media-grid">
              <div v-for="(asset, index) in previewAssets" :key="asset.assetId" class="preview-media-tile">
                <span>{{ String(index + 1).padStart(2, '0') }}</span>
                <ImageIcon :size="22" />
                <strong>{{ asset.label }}</strong>
                <small>{{ asset.kind }} · {{ asset.sha256?.slice(0, 10) ?? 'hash missing' }}</small>
              </div>
            </div>
            <div v-if="props.publication.platform !== 'x'" class="platform-preview-tags">
              <span v-for="tag in pack.tags" :key="tag">#{{ tag }}</span>
            </div>
            <a v-if="safeCtaUrl && props.publication.platform !== 'x'" :href="safeCtaUrl" target="_blank" rel="noopener noreferrer" tabindex="-1">
              <Link2 :size="14" />{{ pack?.ctaText || safeCtaUrl }}
            </a>
          </article>

          <footer class="platform-preview-actions">
            <span v-for="(label, index) in interactionLabels" :key="label">
              <MessageCircle v-if="index === 0" :size="14" />
              <Repeat2 v-else-if="index === 1" :size="14" />
              <ShieldCheck v-else :size="14" />
              {{ label }}
            </span>
          </footer>
        </section>

        <aside class="preview-audit-note">
          <ShieldCheck :size="16" />
          <p><strong>模拟边界</strong>{{ preset.notice }}</p>
          <code>PACK {{ pack.contentHash.slice(0, 12) }} · SOURCE REV {{ pack.sourceRevision }} · CAMPAIGN REV {{ props.campaign.revision }}<template v-if="pack.source"> · BLOG {{ pack.source.revision.slice(0, 12) }}</template></code>
        </aside>
      </div>

      <DialogFooter>
        <span v-if="copyState === 'error'" class="copy-status copy-status-error" role="alert">浏览器未允许复制，请手动选择正文。</span>
        <Button v-if="isWechatOfficial" type="button" variant="outline" @click="copyWechatArticle">
          <Check v-if="copyState === 'copied'" :size="16" />
          <Clipboard v-else :size="16" />
          {{ copyState === 'copied' ? '已复制富文本正文' : '复制富文本正文' }}
        </Button>
        <Button type="button" variant="outline" @click="open = false">
          关闭预览
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.publication-preview-dialog {
  width: min(920px, calc(100vw - 32px));
}

.publication-preview-scroll {
  display: grid;
  gap: 12px;
  max-height: min(74vh, 820px);
  overflow: auto;
  padding-right: 4px;
}

.platform-preview-shell {
  width: min(720px, 100%);
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--preview-accent) 34%, var(--line-strong));
  border-radius: 18px;
  color: #16181c;
  background: #fff;
  box-shadow: 0 18px 48px rgb(0 0 0 / 0.12);
}

.platform-preview-chrome {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border-bottom: 1px solid #e8e8e8;
  color: #5c6166;
  font-size: 0.68rem;
}

.platform-preview-chrome > span:last-child {
  color: var(--preview-accent);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.56rem;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.feed-preview-card,
.article-preview-card {
  padding: 20px;
}

.preview-author-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.preview-author-row strong,
.preview-author-row small {
  display: block;
}

.preview-author-row small {
  margin-top: 2px;
  color: #8a8f94;
  font-size: 0.62rem;
}

.preview-avatar {
  display: grid;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  color: #fff;
  background: var(--preview-accent);
  font-family: 'IBM Plex Mono', monospace;
  place-content: center;
}

.feed-preview-card h2,
.article-preview-card h2 {
  margin: 17px 0 10px;
  font-size: 1.18rem;
  line-height: 1.42;
}

.preview-body-copy {
  max-height: 260px;
  overflow: auto;
  margin: 0;
  color: #33373b;
  font-size: 0.86rem;
  line-height: 1.72;
  white-space: pre-wrap;
}

.wechat-copy-article {
  max-height: 480px;
  overflow: auto;
  margin-top: 14px;
  padding: 0 4px;
}

.copy-status {
  align-self: center;
  margin-right: auto;
  color: var(--ink-soft);
  font-size: 0.68rem;
}

.copy-status-error {
  color: var(--danger);
}

.preview-media-grid {
  display: grid;
  gap: 6px;
  margin-top: 18px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.preview-media-tile {
  position: relative;
  display: grid;
  min-height: 138px;
  padding: 14px;
  border-radius: 8px;
  color: #fff;
  background: linear-gradient(145deg, color-mix(in srgb, var(--preview-accent) 76%, #111), #14171a);
  place-content: end start;
}

.preview-media-tile > span {
  position: absolute;
  top: 10px;
  right: 11px;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.62rem;
}

.preview-media-tile strong {
  margin-top: 8px;
  font-size: 0.72rem;
}

.preview-media-tile small {
  margin-top: 4px;
  color: rgb(255 255 255 / 0.7);
  font-size: 0.54rem;
}

.platform-preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 15px;
  color: var(--preview-accent);
  font-size: 0.72rem;
}

.feed-preview-card > a,
.article-preview-card > a {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 15px;
  padding: 10px 12px;
  border-radius: 7px;
  color: color-mix(in srgb, var(--preview-accent) 80%, #111);
  background: color-mix(in srgb, var(--preview-accent) 8%, #f5f5f5);
  font-size: 0.72rem;
  pointer-events: none;
}

.release-kicker {
  display: inline-flex;
  margin-top: 20px;
  padding: 4px 8px;
  border: 1px solid #2f81f7;
  border-radius: 999px;
  color: #2f81f7;
  font-size: 0.62rem;
  font-weight: 700;
}

.article-asset-list {
  display: grid;
  gap: 6px;
  margin-top: 18px;
}

.article-asset-list span {
  padding: 9px 11px;
  border: 1px solid #e4e7ea;
  border-radius: 6px;
  color: #5d6268;
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.62rem;
}

.vertical-preview-frame {
  position: relative;
  width: min(360px, calc(100% - 32px));
  min-height: 580px;
  margin: 16px auto;
  overflow: hidden;
  border-radius: 24px;
  color: #fff;
  background: #090a0b;
}

.vertical-preview-media {
  display: grid;
  min-height: 580px;
  padding: 30px;
  color: rgb(255 255 255 / 0.82);
  background: radial-gradient(circle at 70% 20%, color-mix(in srgb, var(--preview-accent) 55%, transparent), transparent 38%), linear-gradient(160deg, #1e2327, #050607);
  place-content: center;
  text-align: center;
}

.vertical-preview-media strong,
.vertical-preview-media small {
  margin-top: 10px;
}

.vertical-preview-media small {
  color: rgb(255 255 255 / 0.55);
}

.vertical-preview-copy {
  position: absolute;
  right: 18px;
  bottom: 24px;
  left: 18px;
  text-shadow: 0 1px 8px #000;
}

.vertical-preview-copy h3 {
  margin: 8px 0;
  font-size: 1rem;
}

.vertical-preview-copy p {
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  font-size: 0.72rem;
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  white-space: pre-wrap;
}

.platform-preview-actions {
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 12px;
  padding: 12px 16px;
  border-top: 1px solid #e8e8e8;
  color: #747a80;
  font-size: 0.66rem;
}

.platform-preview-actions span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.preview-audit-note {
  display: grid;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--ink-soft);
  background: var(--surface-subtle);
  grid-template-columns: auto 1fr auto;
}

.preview-audit-note p,
.preview-audit-note strong {
  margin: 0;
}

.preview-audit-note strong {
  display: block;
  margin-bottom: 3px;
  color: var(--ink);
  font-size: 0.68rem;
}

.preview-audit-note p {
  font-size: 0.62rem;
  line-height: 1.5;
}

.preview-audit-note code {
  color: var(--ink-faint);
  font-size: 0.55rem;
  white-space: nowrap;
}

@media (max-width: 620px) {
  .preview-media-grid {
    grid-template-columns: 1fr;
  }

  .preview-audit-note {
    grid-template-columns: auto 1fr;
  }

  .preview-audit-note code {
    grid-column: 2;
    white-space: normal;
  }
}
</style>
