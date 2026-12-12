<script setup lang="ts">
import { Copy, Download, ExternalLink, Smartphone } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import { NuxtLink } from '#components'
import { buildCreatorStyleHandoff, parseCreatorStyle } from '#shared/creator-style'
import { downloadBrowserBlob } from '../../utils/browser-download'
import PublicationMarkdownArticle from '../publications/PublicationMarkdownArticle.vue'
import { Button } from '../ui/button'
import CreatorStyleExpressions from './CreatorStyleExpressions.vue'
import CreatorStyleFrame from './CreatorStyleFrame.vue'
import CreatorStyleMotion from './CreatorStyleMotion.vue'

const props = defineProps<{ source: string }>()
const document = computed(() => parseCreatorStyle(props.source))
const profile = computed(() => document.value.profile)
const video = computed(() => profile.value['x-video'])
const selectedId = shallowRef('opening')
const showPreviousCharacter = shallowRef(false)
const sample = computed(() => video.value.samples.find(item => item.id === selectedId.value) ?? video.value.samples[0]!)
const frameProfile = computed(() => showPreviousCharacter.value && video.value.character.previous
  ? { ...profile.value, 'x-video': { ...video.value, character: video.value.character.previous } }
  : profile.value)
const message = shallowRef('')
const copyFailed = shallowRef(false)
const handoff = computed(() => buildCreatorStyleHandoff(props.source))
const visualAdopted = computed(() => video.value.staticStatus === 'adopted' && video.value.motionStatus === 'adopted' && video.value.expressions?.status === 'adopted')
const documentLabel = computed(() => video.value.status === 'baseline' ? '视觉基线' : '风格草案')
const previewLabel = computed(() => selectedId.value === 'motion' ? '静音动态样片 · 16:9' : selectedId.value === 'expressions' ? '角色表情对照' : video.value.staticStatus === 'adopted' ? '静态基线 · 16:9' : '静态候选 · 16:9')
const statusLabels = { 'candidate': '候选，待校准', 'unverified': '待实际样片验证', 'ready-for-review': '已准备，待审阅采用', 'adopted': '已采用，按文档范围复用' }

async function copyHandoff() {
  try {
    await navigator.clipboard.writeText(handoff.value)
    copyFailed.value = false
    message.value = '风格摘要与制作交接已复制。可粘贴到当前 Campaign 的 Codex 任务中；外部工具请同时附上下载的 DESIGN 文件。'
  }
  catch {
    copyFailed.value = true
    message.value = '剪贴板不可用，可从下方文本框手动复制。'
  }
}

function download() {
  downloadBrowserBlob(new Blob([props.source], { type: 'text/markdown;charset=utf-8' }), `xiaoyun-design-${video.value.revision}.md`)
}
</script>

<template>
  <div class="page-stack creator-style-page">
    <header class="creator-style-head">
      <div>
        <p class="utility-label">
          小云梦工坊 / 创作风格
        </p>
        <h1>把风格，慢慢做成自己的。</h1>
        <p class="style-direction">
          {{ video.direction }}。{{ profile.description }}
        </p>
      </div>
      <div class="style-actions">
        <Button as-child variant="outline">
          <NuxtLink to="/portrait-preview">
            <Smartphone :size="16" />竖屏遮挡预览
          </NuxtLink>
        </Button>
        <Button variant="outline" @click="download">
          <Download :size="16" />下载{{ documentLabel }}
        </Button>
        <Button @click="copyHandoff">
          <Copy :size="16" />复制制作交接
        </Button>
      </div>
    </header>

    <p v-if="message" class="style-message" role="status">
      {{ message }}
    </p>
    <label v-if="copyFailed" class="handoff-fallback">
      手动复制制作交接
      <textarea :value="handoff" readonly rows="8" />
    </label>

    <div class="style-workspace">
      <section class="style-samples" aria-labelledby="sample-title">
        <header class="style-section-heading">
          <div>
            <span class="utility-label">01 / 静态与动态校准</span><h2 id="sample-title">
              扁平 Q 版小云，让轮廓与反转更清楚
            </h2>
          </div>
          <span class="style-draft-label">{{ previewLabel }}</span>
        </header>
        <div class="style-sample-switch" role="group" aria-label="切换静态与动态样张">
          <button v-for="item in video.samples" :key="item.id" type="button" class="focus-ring" :aria-pressed="selectedId === item.id" @click="selectedId = item.id">
            {{ item.label }}
          </button>
          <button v-if="video.motion" type="button" class="focus-ring" :aria-pressed="selectedId === 'motion'" @click="selectedId = 'motion'">
            动态 · 看反转节奏
          </button>
          <button v-if="video.expressions" type="button" class="focus-ring" :aria-pressed="selectedId === 'expressions'" @click="selectedId = 'expressions'">
            角色 · 看表情
          </button>
        </div>
        <CreatorStyleMotion v-if="selectedId === 'motion' && video.motion" :motion="video.motion" />
        <CreatorStyleExpressions v-else-if="selectedId === 'expressions' && video.expressions" :expressions="video.expressions" />
        <template v-else>
          <div v-if="video.character.previous && sample.character" class="style-character-compare" role="group" aria-label="角色版本对比">
            <button type="button" class="focus-ring" :aria-pressed="!showPreviousCharacter" @click="showPreviousCharacter = false">
              {{ video.character.adoption ? 'V2 · 当前采用' : 'V2 · 扁平简化' }}
            </button>
            <button type="button" class="focus-ring" :aria-pressed="showPreviousCharacter" @click="showPreviousCharacter = true">
              V1 · 更多细节
            </button>
          </div>
          <CreatorStyleFrame :profile="frameProfile" :sample="sample" />
          <p class="sample-note">
            {{ sample.note }}
          </p>
        </template>
        <a class="character-source" :href="video.character.sourceUrl" target="_blank" rel="noreferrer"><ExternalLink :size="13" />{{ selectedId === 'motion' || selectedId === 'expressions' ? video.character.description : frameProfile['x-video'].character.description }}</a>
      </section>

      <aside class="style-baseline" aria-label="风格初始化状态">
        <span class="utility-label">02 / 风格基线</span>
        <h2>已确定与待完善。</h2>
        <dl>
          <div><dt>整体方向</dt><dd>已确认 · {{ video.directionConfirmedAt }}</dd></div>
          <div><dt>角色外观</dt><dd>{{ video.character.adoption ? `已采用 · ${video.character.adoption.confirmedAt}` : '候选，待选择' }}</dd></div>
          <div v-if="video.expressions">
            <dt>表情扩展</dt><dd>{{ statusLabels[video.expressions.status] }}</dd>
          </div>
          <div><dt>静态排版</dt><dd>{{ statusLabels[video.staticStatus] }}</dd></div>
          <div><dt>动态样片</dt><dd>{{ statusLabels[video.motionStatus] }}</dd></div>
          <div><dt>声音</dt><dd>本轮静音，口播与音效待校准</dd></div>
        </dl>
        <div class="style-swatches" :aria-label="video.staticStatus === 'adopted' ? '基线配色' : '候选配色'">
          <span v-for="(color, key) in profile.colors" :key="key" :title="`${key}: ${color}`"><i :style="{ backgroundColor: color }" /><code>{{ color }}</code></span>
        </div>
        <p>真实产品保留自己的品牌；蓝白用于栏目包装、角色与叙事连接。</p>
        <div class="style-next">
          <span class="utility-label">下一步</span>
          <h3>{{ visualAdopted ? '视觉已定，等你的文字稿。' : video.character.adoption ? '角色已定，接着看画面与声音。' : '一起确认这版外观和节奏。' }}</h3>
          <p v-if="visualAdopted">
            文字稿准备好后，先整理口播稿与分镜草案；用实际口播确定时长，再制作动画、字幕、音乐和音效。DESIGN 继续积累，当前视觉基线直接沿用。
          </p>
          <p v-else>
            DESIGN 会继续积累：已采用的画风保持稳定，新表情与动态样片分别审阅。接着整体看排版、表情和动作，再用实际口播校准声音。
          </p>
        </div>
      </aside>
    </div>

    <details class="style-specification">
      <summary>阅读完整风格约定 <span>{{ documentLabel }} {{ video.revision }}</span></summary>
      <div class="style-document">
        <PublicationMarkdownArticle :markdown="document.markdown" />
      </div>
    </details>
    <p class="style-source-note">
      风格约定随 Studio 仓库 DESIGN.md 保存。采用到具体视频时，在该期 Brief 固定范围与版本；更新此页不会覆盖已有制作稿。
    </p>
  </div>
</template>

<style scoped>
.creator-style-page { gap: var(--space-6); padding-block: var(--space-6); }
.creator-style-head { display: flex; align-items: end; justify-content: space-between; gap: var(--space-6); flex-wrap: wrap; }
.creator-style-head h1 { margin: 12px 0; font-size: clamp(1.8rem, 3.8vw, 3.5rem); font-weight: 550; letter-spacing: -.04em; }
.style-direction { color: var(--ink-soft); margin: 0; line-height: 1.8; }
.style-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.style-workspace { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: var(--space-6); align-items: start; }
.style-samples { min-width: 0; }
.style-section-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-3); margin-bottom: 18px; }
.style-section-heading h2 { margin: 8px 0 0; font-size: var(--text-base); font-weight: 550; }
.style-draft-label { padding: 5px 8px; border: 1px solid var(--line); font-size: var(--text-xs); color: var(--ink-soft); }
.style-sample-switch { display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; margin-bottom: 12px; border: 1px solid var(--line); border-radius: var(--radius-control); }
.style-sample-switch button { flex: 1; padding: 10px; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink-soft); cursor: pointer; font: inherit; font-size: var(--text-xs); white-space: nowrap; }
.style-sample-switch button[aria-pressed='true'] { background: rgb(var(--interactive-rgb) / .1); color: var(--interactive-strong); }
.style-character-compare { display: flex; gap: 12px; flex-wrap: wrap; margin: 0 0 12px; }
.style-character-compare button { border: 0; border-bottom: 2px solid transparent; padding: 8px 2px; background: transparent; color: var(--ink-soft); font-size: var(--text-xs); cursor: pointer; }
.style-character-compare button[aria-pressed='true'] { color: var(--interactive-strong); border-bottom-color: currentColor; }
.sample-note, .style-source-note, .style-message { font-size: var(--text-sm); line-height: 1.8; color: var(--ink-soft); }
.sample-note { min-height: 3.6em; margin: 12px 0 4px; }
.character-source { display: flex; gap: 6px; align-items: start; color: var(--ink-soft); font-size: var(--text-xs); line-height: 1.7; }
.character-source svg { flex: none; margin-top: 3px; }
.style-baseline { padding: 24px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--panel-background); }
.style-baseline h2 { font-size: 1.15rem; line-height: 1.6; margin: 12px 0 18px; }
.style-baseline dl { margin: 0; }
.style-baseline dl > div { padding: 12px 0; border-bottom: 1px solid var(--line); }
.style-baseline dt { font-size: var(--text-xs); color: var(--ink-soft); }
.style-baseline dd { margin: 5px 0 0; font-size: var(--text-sm); }
.style-swatches { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 22px; }
.style-swatches span { min-width: 0; }
.style-swatches i { display: block; height: 28px; border: 1px solid var(--line); border-radius: 3px; }
.style-swatches code { display: block; margin-top: 5px; color: var(--ink-soft); font-size: var(--text-xs); }
.style-baseline p { font-size: var(--text-sm); line-height: 1.8; color: var(--ink-soft); }
.style-next { margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--line); }
.style-next h3 { font-size: var(--text-sm); line-height: 1.7; }
.style-specification { border: 1px solid var(--line); border-radius: var(--radius-panel); overflow: hidden; }
.style-specification summary { padding: 18px 22px; cursor: pointer; font-size: var(--text-sm); }
.style-specification summary span { margin-left: 12px; color: var(--ink-soft); font-size: var(--text-xs); }
.style-document { padding: 8px clamp(20px, 5vw, 72px) 35px; background: var(--surface); }
.handoff-fallback { display: grid; gap: 8px; }
.handoff-fallback textarea { width: 100%; padding: 14px; color: var(--ink); background: var(--panel-background); border: 1px solid var(--line); }
@media (max-width: 1000px) { .style-workspace { grid-template-columns: 1fr; } }
@media (max-width: 600px) { .creator-style-page { padding-block: 16px; } .style-baseline { padding: 20px; } }
</style>
