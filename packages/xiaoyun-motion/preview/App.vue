<script setup lang="ts">
import type { PreviewStageHandle } from './types'
import { Cloud, RefreshCw, Save } from '@lucide/vue'
import YlfBadge from '@yunlefun/vue/components/YlfBadge.vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfCard from '@yunlefun/vue/components/YlfCard.vue'
import YlfSwitch from '@yunlefun/vue/components/YlfSwitch.vue'
import { useTemplateRef } from 'vue'
import MotionSettings from './components/MotionSettings.vue'
import PlaybackControls from './components/PlaybackControls.vue'
import PreviewStage from './components/PreviewStage.vue'
import { useMotionPreview } from './composables/useMotionPreview'
import { FEATURES } from './constants'

const stage = useTemplateRef<PreviewStageHandle>('stage')
const { motion, source, renderVersion, json, position, duration, playing, ready, busy, saving, closeup, previewSpeed, status, error, dirty, stageReady, seek, togglePlay, restart, reload, setFeature, tune, applyJson, save, download } = useMotionPreview(stage)
</script>

<template>
  <main class="workbench">
    <header class="page-header">
      <div>
        <div class="eyebrow">
          <Cloud :size="18" aria-hidden="true" /> 小云
        </div>
        <h1>动作预览</h1>
        <p class="intro">
          先看动作，需要时再微调。
        </p>
      </div>
      <YlfButton variant="secondary" size="sm" :loading="busy && !saving" :disabled="saving" @click="reload">
        <template #icon>
          <RefreshCw v-if="!busy" :size="14" aria-hidden="true" />
        </template>
        重新载入文件
      </YlfButton>
    </header>

    <YlfCard :hoverable="false" padding="0" class="preview-card">
      <PreviewStage ref="stage" :source="source" :render-version="renderVersion" :closeup="closeup" :ready="ready" @ready="stageReady" />
      <div class="preview-controls">
        <PlaybackControls v-model:speed="previewSpeed" :position="position" :duration="duration" :playing="playing" :disabled="busy || !ready" @play="togglePlay" @restart="restart" @seek="seek" />
        <div class="feature-row">
          <label class="switch-label">
            <YlfSwitch v-model="closeup" size="sm" :disabled="!ready" aria-label="面部特写" />面部特写
          </label>
          <div class="features">
            <label v-for="feature in FEATURES" :key="feature.key" class="switch-label">
              <YlfSwitch :model-value="motion?.[feature.key].enabled ?? false" size="sm" :disabled="busy || !ready" :aria-label="feature.label" @update:model-value="setFeature(feature.key, $event)" />{{ feature.label }}
            </label>
          </div>
        </div>
      </div>
    </YlfCard>

    <div class="review-footer">
      <div class="review-info">
        <span class="motion-name">{{ motion?.name || '正在加载' }}</span>
        <YlfBadge variant="neutral">
          静音口型
        </YlfBadge>
        <YlfBadge v-if="dirty" variant="warning" appearance="soft">
          未保存
        </YlfBadge>
      </div>
      <YlfButton size="sm" :variant="dirty ? 'primary' : 'secondary'" :loading="saving" :disabled="busy || !ready || !dirty" @click="save">
        <template #icon>
          <Save v-if="!saving" :size="14" aria-hidden="true" />
        </template>
        保存微调
      </YlfButton>
    </div>
    <p class="status" role="status">
      {{ status }}
    </p>
    <p v-if="error" class="error" role="alert">
      {{ error }}
    </p>
    <MotionSettings v-if="motion" v-model:json="json" :motion="motion" :disabled="busy || !ready" @tune="tune" @apply="applyJson" @download="download" />
  </main>
</template>

<style scoped>
.workbench { width: min(1120px, 100%); margin: 0 auto; padding: 40px 32px 48px; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
.eyebrow { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; color: var(--ylf-c-brand); margin-bottom: 8px; }
h1 { font: 600 30px/1.3 var(--ylf-font-heading); letter-spacing: -0.02em; margin: 0; }
.intro { margin: 10px 0 0; font-size: 14px; color: var(--ylf-c-text-3); }
.preview-controls { padding: 24px; }
.feature-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--ylf-c-border); }
.features { display: flex; gap: 24px; }
.switch-label { display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--ylf-c-text-2); white-space: nowrap; cursor: pointer; }
.review-footer { display: flex; justify-content: space-between; align-items: center; gap: 20px; margin-top: 24px; }
.review-info { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.motion-name { font-size: 14px; font-weight: 500; }
.status { font-size: 12px; color: var(--ylf-c-text-3); margin: 12px 0 24px; min-height: 18px; }
.error { padding: 16px; border: 1px solid var(--ylf-status-danger); border-radius: var(--ylf-radius); color: var(--ylf-status-danger-text); background: var(--ylf-status-danger-soft); font-size: 13px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 760px) { .workbench { padding: 24px 16px 32px; } .preview-controls { padding: 20px 16px; } .feature-row { flex-wrap: wrap; } .features { gap: 20px; } }
@media (max-width: 420px) { .page-header { gap: 16px; } h1 { font-size: 26px; } .intro { max-width: 160px; line-height: 1.6; } .review-footer { align-items: flex-start; } .review-info { gap: 8px; } .features { gap: 12px; } .switch-label { gap: 6px; font-size: 12px; } }
</style>
