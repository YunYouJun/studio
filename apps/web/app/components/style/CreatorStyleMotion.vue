<script setup lang="ts">
import type { CreatorStyle } from '../../../shared/creator-style-types'
import { onMounted, shallowRef, useTemplateRef, watch } from 'vue'

const props = defineProps<{ motion: NonNullable<CreatorStyle['x-video']['motion']> }>()
const player = useTemplateRef<HTMLVideoElement>('player')
const unavailable = shallowRef(false)
onMounted(() => {
  unavailable.value = Boolean(player.value?.error)
})
watch(() => props.motion.url, () => {
  unavailable.value = false
})
</script>

<template>
  <div class="style-motion">
    <div v-if="unavailable" class="motion-unavailable" role="status">
      <strong>这份样片当前不可用</strong>
      <p>请在保存了本地校准素材的 Studio 查看。部署后的媒体需通过 Drive/COS 引用。</p>
    </div>
    <video v-else ref="player" :key="motion.url" :src="motion.url" controls playsinline preload="metadata" aria-label="小云 Q 版动态校准样片" @error="unavailable = true" />
    <p class="motion-note">
      {{ motion.durationSeconds }} 秒 · {{ motion.fps }} fps · 静音。{{ motion.description }}
    </p>
    <dl class="motion-rules">
      <div v-for="rule in motion.rules" :key="rule.title">
        <dt>{{ rule.title }}</dt><dd>{{ rule.detail }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.style-motion video, .motion-unavailable { display: block; width: 100%; aspect-ratio: 16 / 9; background: var(--surface); }
.motion-unavailable { display: flex; flex-direction: column; justify-content: center; padding: 32px; }
.motion-note, .motion-unavailable p { font-size: var(--text-sm); line-height: 1.8; color: var(--ink-soft); }
.motion-rules { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 18px 0; }
.motion-rules div { padding-top: 12px; border-top: 1px solid var(--line); }
.motion-rules dt { font-size: var(--text-sm); font-weight: 600; }
.motion-rules dd { margin: 6px 0 0; color: var(--ink-soft); font-size: var(--text-xs); line-height: 1.8; }
@media (max-width: 600px) { .motion-rules { grid-template-columns: 1fr; } }
</style>
