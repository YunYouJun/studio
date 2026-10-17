<script setup lang="ts">
import type { CampaignContentDocument } from '@yunyoujun/studio-core'
import { ChevronDown, FileText, Info, Mic } from '@lucide/vue'
import { computed } from 'vue'
import { parseMarkdownPreview } from '../../utils/markdown-preview'

const props = defineProps<{ document: CampaignContentDocument, draft?: boolean }>()
const blocks = computed(() => parseMarkdownPreview(props.document.markdown))
</script>

<template>
  <div class="reader-details">
    <details class="reader-disclosure">
      <summary class="reader-summary">
        <Mic :size="18" /><span><strong>录音前，看这几条就够了</strong><small>环境、停顿与文件保存</small></span><ChevronDown class="reader-chevron" :size="18" />
      </summary>
      <div class="reader-detail-body">
        <ul class="reader-tips">
          <li><strong>像讲故事一样读。</strong>只念正文，不念段落标题；不用追赶分镜时长。</li>
          <li><strong>首尾各留 3 秒安静。</strong>手机离嘴约 15–20 cm，略偏侧，尽量避开风声。</li>
          <li><strong>录两遍，留原件。</strong>用上方录音入口试听并下载到电脑；也可以用语音备忘录录制后 AirDrop 到 Mac，暂不裁剪或降噪。</li>
        </ul>
      </div>
    </details>
    <details class="reader-disclosure">
      <summary class="reader-summary">
        <FileText :size="18" /><span><strong>完整脚本与发音备注</strong><small>查看其他角色的台词和交接方式</small></span><ChevronDown class="reader-chevron" :size="18" />
      </summary>
      <div class="reader-detail-body reader-document">
        <template v-for="(block, index) in blocks" :key="index">
          <h3 v-if="block.kind === 'heading'" class="document-heading">
            {{ block.tokens.map(token => token.text).join('') }}
          </h3>
          <p v-else-if="block.kind === 'paragraph' || block.kind === 'blockquote'" class="document-paragraph">
            {{ block.tokens.map(token => token.text).join('') }}
          </p>
          <component :is="block.ordered ? 'ol' : 'ul'" v-else-if="block.kind === 'list'" class="document-list">
            <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
              {{ item.map(token => token.text).join('') }}
            </li>
          </component>
          <pre v-else-if="block.kind === 'code'" class="document-code">{{ block.code }}</pre>
        </template>
      </div>
    </details>
    <details class="reader-disclosure">
      <summary class="reader-summary">
        <Info :size="18" /><span><strong>文案来源</strong><small>{{ props.draft ? '本地草稿 · 尚未同步到企划' : `企划脚本 · 版本 ${props.document.sourceRevision}` }}</small></span><ChevronDown class="reader-chevron" :size="18" />
      </summary>
      <div class="reader-detail-body">
        <p>{{ props.draft ? '当前读取本地工作区的最新脚本，可能包含未提交的修改。正式制作前，需要与企划版本对齐。' : '当前显示企划绑定的脚本版本。' }}查看或复制不会更改审批，也不会发布内容。</p>
        <p>提词只提取明确标注「/ 作者」的段落，不改写正文。</p>
        <div class="reader-metadata">
          <span class="reader-tag reader-source">
            <span class="reader-tag-label">{{ props.document.artifactRef ? '文件' : '来源' }}</span>
            <code>{{ props.document.artifactRef || props.document.label }}</code>
          </span>
          <span class="reader-tag reader-hash" :title="`完整内容指纹：${props.document.contentHash}`">
            <span class="reader-tag-label">内容指纹</span>
            <code>{{ props.document.contentHash.slice(0, 12) }}</code>
          </span>
        </div>
        <p class="reader-hash-help">
          内容指纹用于核对内容是否变化，此处显示前 12 位。
        </p>
      </div>
    </details>
  </div>
</template>

<style scoped>
.reader-details { border-top: 1px solid var(--line); }
.reader-disclosure { border-bottom: 1px solid var(--line); }
.reader-summary { display: flex; align-items: center; gap: 14px; padding: 20px 24px; list-style: none; cursor: pointer; border-radius: 8px; }
.reader-summary::-webkit-details-marker { display: none; }
.reader-summary:hover { background: rgb(var(--interactive-rgb) / 0.045); }
.reader-summary:focus-visible { outline: 2px solid var(--interactive); outline-offset: -3px; }
.reader-summary > span { flex: 1; }
.reader-summary strong, .reader-summary small { display: block; }
.reader-summary strong { font-size: 14px; font-weight: 550; }
.reader-summary small { color: var(--ink-soft); margin-top: 5px; font-size: 12px; }
.reader-summary > svg { color: var(--ink-soft); flex-shrink: 0; }
.reader-chevron { transition: transform 180ms ease; }
.reader-disclosure[open] .reader-chevron { transform: rotate(180deg); }
.reader-disclosure[open] .reader-summary { color: var(--interactive); }
.reader-detail-body { padding: 0 24px 24px 56px; color: var(--ink-soft); font-size: 14px; line-height: 1.9; overflow-wrap: anywhere; }
.reader-tips { padding-left: 18px; margin: 0; display: grid; gap: 10px; }
.reader-tips strong { color: var(--ink); font-weight: 550; }
.reader-document { max-width: 760px; }
.document-heading { font-size: 17px; color: var(--ink); margin: 24px 0 12px; }
.document-paragraph { margin: 12px 0; }
.document-list { padding-left: 20px; }
.document-code { white-space: pre-wrap; }
.reader-metadata { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; margin-top: 16px; }
.reader-tag { display: inline-flex; align-items: baseline; gap: 8px; max-width: 100%; min-width: 0; padding: 4px 10px; border: 1px solid var(--line); border-radius: 8px; font-size: 12px; line-height: 1.6; }
.reader-tag-label { flex-shrink: 0; font-weight: 550; }
.reader-tag code { min-width: 0; font-size: inherit; overflow-wrap: anywhere; }
.reader-source { color: var(--ink); background: rgb(var(--interactive-rgb) / 0.035); }
.reader-hash { color: var(--interactive); background: rgb(var(--interactive-rgb) / 0.08); border-color: rgb(var(--interactive-rgb) / 0.18); }
.reader-hash-help { margin: 8px 0 0; font-size: 12px; }
@media (max-width: 600px) { .reader-summary { padding: 18px 16px; } .reader-detail-body { padding: 0 20px 22px; } }
@media (prefers-reduced-motion: reduce) { .reader-chevron { transition: none; } }
</style>
