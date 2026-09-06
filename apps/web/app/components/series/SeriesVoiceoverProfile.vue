<script setup lang="ts">
import type { SeriesVoiceoverProfile } from '@yunyoujun/studio-core'
import { AudioLines } from '@lucide/vue'
import { Badge } from '../ui/badge'

interface Props {
  profile: SeriesVoiceoverProfile
}

const props = defineProps<Props>()
</script>

<template>
  <section class="voiceover-profile">
    <header class="voiceover-profile-head">
      <div>
        <span class="utility-label">Voice direction</span>
        <h2>小云栏目配音</h2>
      </div>
      <div class="voiceover-provider">
        <AudioLines :size="18" />
        <span>{{ props.profile.provider }} / {{ props.profile.model }}</span>
      </div>
    </header>

    <div class="voiceover-options">
      <article class="voiceover-option primary">
        <Badge variant="success">
          栏目默认
        </Badge>
        <strong>{{ props.profile.defaultVoice.label }}</strong>
        <code>{{ props.profile.defaultVoice.voiceId }}</code>
        <p>可爱、有点小得意，适合项目展示与 60–90 秒旁白。</p>
      </article>

      <article v-if="props.profile.longFormVoice" class="voiceover-option">
        <Badge variant="muted">
          长篇备选
        </Badge>
        <strong>{{ props.profile.longFormVoice.label }}</strong>
        <code>{{ props.profile.longFormVoice.voiceId }}</code>
        <p>语气更自然、疲劳感更低，长篇内容需要收敛角色感时使用。</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.voiceover-profile {
  display: grid;
  gap: 16px;
}

.voiceover-profile-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.voiceover-profile-head h2 {
  margin: 5px 0 0;
  font-size: 1.25rem;
}

.voiceover-provider {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--ink-soft);
  font-family: 'IBM Plex Mono', monospace;
  font-size: 0.74rem;
}

.voiceover-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.voiceover-option {
  display: grid;
  align-content: start;
  gap: 10px;
  min-height: 160px;
  padding: 20px;
  border: 1px solid var(--line);
  background: var(--surface-subtle);
}

.voiceover-option + .voiceover-option {
  border-left: 0;
}

.voiceover-option.primary {
  background: linear-gradient(145deg, rgb(var(--interactive-rgb) / 0.11), transparent 70%), var(--surface-subtle);
}

.voiceover-option strong {
  font-size: 1.05rem;
}

.voiceover-option code {
  width: fit-content;
  color: var(--interactive-hover);
  font-size: 0.78rem;
}

.voiceover-option p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.86rem;
  line-height: 1.65;
}

@media (max-width: 720px) {
  .voiceover-profile-head {
    display: grid;
  }

  .voiceover-options {
    grid-template-columns: 1fr;
  }

  .voiceover-option + .voiceover-option {
    border-top: 0;
    border-left: 1px solid var(--line);
  }
}
</style>
