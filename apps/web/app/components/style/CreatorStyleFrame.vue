<script setup lang="ts">
import type { CreatorStyle, CreatorStyleSample } from '../../../shared/creator-style-types'
import { computed, onMounted, shallowRef, useTemplateRef, watch } from 'vue'

const props = defineProps<{ profile: CreatorStyle, sample: CreatorStyleSample }>()
const imageFailed = shallowRef(false)
const characterImage = useTemplateRef<HTMLImageElement>('characterImage')
onMounted(() => {
  // An SSR image may finish failing before Vue attaches its error listener.
  const image = characterImage.value
  if (image?.complete && image.naturalWidth === 0)
    imageFailed.value = true
})
watch(() => props.profile['x-video'].character.url, () => {
  imageFailed.value = false
})
const frameStyle = computed(() => ({
  ...Object.fromEntries(Object.entries(props.profile.colors).map(([key, value]) => [`--video-${key}`, value])),
  fontFamily: props.profile.typography.fontFamily,
  aspectRatio: `${props.profile['x-video'].canvas.width} / ${props.profile['x-video'].canvas.height}`,
}))
</script>

<template>
  <figure class="style-frame" :style="frameStyle" :aria-label="sample.label">
    <div class="style-frame-canvas" :class="{ 'with-character': sample.character, 'with-chibi': profile['x-video'].character.presentation === 'chibi' }">
      <span class="frame-eyebrow">{{ sample.eyebrow }}</span>
      <div class="frame-copy">
        <h2>{{ sample.title }}</h2>
        <p>{{ sample.body }}</p>
      </div>
      <template v-if="sample.character">
        <img v-if="!imageFailed" ref="characterImage" class="frame-character" :src="profile['x-video'].character.url" :alt="profile['x-video'].character.alt" referrerpolicy="no-referrer" @error="imageFailed = true">
        <p v-else class="frame-image-error" role="status">
          角色素材暂时无法加载。请在保存了本地样张的工作台查看。
        </p>
      </template>
      <svg v-else class="frame-diagram" viewBox="0 0 660 220" role="img" aria-label="办公室的工位搬到卧室，工作消息仍在出现">
        <g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">
          <rect x="25" y="25" width="210" height="155" rx="8" opacity=".25" />
          <path d="M50 125h155M70 125v35M185 125v35M110 98v27" />
          <rect x="80" y="55" width="60" height="43" rx="4" />
          <path d="M270 105h70m-14-12 14 12-14 12" />
          <rect x="375" y="25" width="250" height="155" rx="8" opacity=".25" />
          <path d="M395 125h125M410 125v35M505 125v35M460 98v27" />
          <rect x="430" y="55" width="60" height="43" rx="4" />
          <path d="M532 106v53m0-42h66v42m-66-17h66m-55-25v-12h20v12" />
          <path d="M542 42h58v31h-35l-13 10v-10h-10z" />
        </g>
        <g fill="currentColor" font-size="14" text-anchor="middle">
          <text x="130" y="207">办公室</text><text x="500" y="207">卧室 · 消息继续</text>
          <text x="571" y="63">+ 1</text>
        </g>
      </svg>
      <footer class="frame-footer">
        <span>{{ profile.name }}</span><span>YUNYOUJUN</span>
      </footer>
    </div>
  </figure>
</template>

<style scoped>
.style-frame { container-type: inline-size; width: 100%; margin: 0; overflow: hidden; color: var(--video-ink); background: var(--video-canvas); }
.style-frame-canvas { position: relative; width: 100%; height: 100%; padding: 5cqw 6cqw; }
.frame-eyebrow { position: relative; z-index: 1; color: var(--video-primary); font-size: 1.45cqw; letter-spacing: .14em; }
.frame-copy { position: relative; z-index: 1; max-width: 91%; margin-top: 5cqw; }
.frame-copy h2 { margin: 0; font-size: 5.3cqw; font-weight: 650; line-height: 1.28; letter-spacing: -.035em; white-space: pre-line; }
.frame-copy p { max-width: 90%; margin: 2.6cqw 0 0; font-size: 1.7cqw; line-height: 1.8; color: var(--video-muted); }
.with-character { background: var(--video-surface); }
.with-character .frame-copy { max-width: 60%; margin-top: 8cqw; }
.with-character .frame-copy h2 { font-size: 4.5cqw; }
.frame-character { position: absolute; right: 3%; bottom: 0; height: 94%; width: 36%; object-fit: cover; object-position: top center; }
.with-chibi .frame-character { right: 5%; bottom: 10%; height: 75%; width: 33%; object-fit: contain; object-position: center; }
.with-chibi .frame-copy { max-width: 58%; }
.frame-image-error { position: absolute; right: 5%; top: 40%; width: 26%; font-size: 1.6cqw; color: var(--video-muted); }
.frame-diagram { position: absolute; right: 5%; bottom: 6.5%; width: 67%; height: 39%; color: var(--video-primary); }
.frame-footer { position: absolute; z-index: 1; bottom: 4cqw; left: 6cqw; right: 6cqw; display: flex; justify-content: space-between; font-size: 1.25cqw; letter-spacing: .14em; color: var(--video-muted); }
</style>
