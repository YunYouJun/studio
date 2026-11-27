<script setup lang="ts">
import type { DirectorOptics, DirectorPresetId, StillMotionDirector } from '../../src/types'
import YlfSelect from '@yunlefun/vue/components/YlfSelect.vue'
import YlfSwitch from '@yunlefun/vue/components/YlfSwitch.vue'
import { DIRECTOR_PRESET_OPTIONS } from '../../src/constants'
import WorkbenchSlider from './WorkbenchSlider.vue'

defineProps<{ disabled: boolean }>()

const director = defineModel<StillMotionDirector>({ required: true })

function changePreset(value: string | undefined) {
  const found = DIRECTOR_PRESET_OPTIONS.find(p => p.value === value)
  if (!found)
    return
  director.value = {
    ...director.value,
    preset: found.value as DirectorPresetId,
    beats: { ...director.value.beats, bpm: found.bpm },
    optics: { ...found.optics },
  }
}

function setOptic<K extends keyof DirectorOptics>(key: K, val: DirectorOptics[K]) {
  director.value = {
    ...director.value,
    optics: { ...director.value.optics, [key]: val },
  }
}
</script>

<template>
  <div class="director-panel">
    <div class="control">
      <label for="dir-preset" class="control-head"><span>流派与运镜预设（Preset）</span></label>
      <YlfSelect
        id="dir-preset"
        :model-value="director.preset"
        :options="DIRECTOR_PRESET_OPTIONS"
        :disabled="disabled"
        size="sm"
        @update:model-value="changePreset"
      />
    </div>

    <div class="grid-2">
      <div class="control">
        <div class="control-head">
          <span>薄透镜 CoC 光圈</span>
          <output>{{ director.optics.aperture.toFixed(1) }}</output>
        </div>
        <WorkbenchSlider :model-value="[director.optics.aperture]" :min="0" :max="20" :step="0.2" :disabled="disabled" label="CoC 光圈" @update:model-value="setOptic('aperture', $event[0])" />
      </div>

      <div class="control">
        <div class="control-head">
          <span>高光保护 Bloom</span>
          <output>{{ director.optics.bloom.toFixed(2) }}</output>
        </div>
        <WorkbenchSlider :model-value="[director.optics.bloom]" :min="0" :max="0.5" :step="0.01" :disabled="disabled" label="高光 Bloom" @update:model-value="setOptic('bloom', $event[0])" />
      </div>

      <div class="control">
        <div class="control-head">
          <span>RGB 色散强度</span>
          <output>{{ director.optics.chromatic.toFixed(4) }}</output>
        </div>
        <WorkbenchSlider :model-value="[director.optics.chromatic]" :min="0" :max="0.008" :step="0.0002" :disabled="disabled" label="RGB 色散" @update:model-value="setOptic('chromatic', $event[0])" />
      </div>

      <div class="control">
        <div class="control-head">
          <span>镜头桶形畸变（Barrel）</span>
          <output>{{ director.optics.barrelGain.toFixed(2) }}×</output>
        </div>
        <WorkbenchSlider :model-value="[director.optics.barrelGain]" :min="0" :max="2" :step="0.05" :disabled="disabled" label="桶形畸变倍率" @update:model-value="setOptic('barrelGain', $event[0])" />
      </div>

      <div class="control">
        <div class="control-head">
          <span>径向缩放模糊（Radial）</span>
          <output>{{ director.optics.radialBlurGain.toFixed(2) }}×</output>
        </div>
        <WorkbenchSlider :model-value="[director.optics.radialBlurGain]" :min="0" :max="2" :step="0.05" :disabled="disabled" label="径向模糊倍率" @update:model-value="setOptic('radialBlurGain', $event[0])" />
      </div>

      <div class="control">
        <div class="control-head">
          <span>体积对角扫光</span>
          <output>{{ director.optics.lightSweepGain.toFixed(2) }}×</output>
        </div>
        <WorkbenchSlider :model-value="[director.optics.lightSweepGain]" :min="0" :max="2" :step="0.05" :disabled="disabled" label="扫光强度" @update:model-value="setOptic('lightSweepGain', $event[0])" />
      </div>
    </div>

    <div class="control">
      <div class="control-head">
        <span>3D 穿梭光斑数量（z: -1100 ~ +460）</span>
        <output>{{ director.optics.sparkCount }} 颗</output>
      </div>
      <WorkbenchSlider :model-value="[director.optics.sparkCount]" :min="0" :max="60" :step="2" :disabled="disabled" label="3D 光斑数量" @update:model-value="setOptic('sparkCount', Math.round($event[0]))" />
    </div>

    <div class="toggles">
      <label class="switch-row">
        <YlfSwitch :model-value="director.optics.impactEnabled" size="sm" :disabled="disabled" aria-label="4 帧漫画冲击帧" @update:model-value="setOptic('impactEnabled', $event)" />
        <span>4 帧漫画冲击帧</span>
      </label>
      <label class="switch-row">
        <YlfSwitch :model-value="director.optics.prismsEnabled" size="sm" :disabled="disabled" aria-label="前景玻璃折射棱镜" @update:model-value="setOptic('prismsEnabled', $event)" />
        <span>玻璃折射棱镜</span>
      </label>
    </div>

    <div class="typo-box">
      <div class="typo-head">
        <span>夹心动态排版（人后 z=-380 / 人前 z=+195）</span>
        <div class="toggles">
          <label class="switch-row">
            <YlfSwitch :model-value="director.typography.showBack" size="sm" :disabled="disabled" aria-label="显示后景主标" @update:model-value="director = { ...director, typography: { ...director.typography, showBack: $event } }" />
            <span>后标</span>
          </label>
          <label class="switch-row">
            <YlfSwitch :model-value="director.typography.showFront" size="sm" :disabled="disabled" aria-label="显示前景机能条" @update:model-value="director = { ...director, typography: { ...director.typography, showFront: $event } }" />
            <span>前条</span>
          </label>
        </div>
      </div>

      <input
        class="field-input"
        :value="director.typography.backTitle"
        :disabled="disabled"
        aria-label="后景大标题"
        placeholder="后景主标题"
        @input="director = { ...director, typography: { ...director.typography, backTitle: ($event.target as HTMLInputElement).value } }"
      >
      <input
        class="field-input"
        :value="director.typography.backSubtitle"
        :disabled="disabled"
        aria-label="后景副标题"
        placeholder="后景副标题"
        @input="director = { ...director, typography: { ...director.typography, backSubtitle: ($event.target as HTMLInputElement).value } }"
      >
      <input
        class="field-input"
        :value="director.typography.frontTitle"
        :disabled="disabled"
        aria-label="前景机能条文字"
        placeholder="前景机能条"
        @input="director = { ...director, typography: { ...director.typography, frontTitle: ($event.target as HTMLInputElement).value } }"
      >
    </div>
  </div>
</template>

<style scoped>
.director-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
}
.control {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.control-head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ylf-c-text-2);
}
output {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  color: var(--ylf-c-text);
}
.toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.switch-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ylf-c-text-2);
  cursor: pointer;
}
.typo-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--ylf-radius-sm);
  border: 1px solid var(--ylf-c-border);
}
.typo-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ylf-c-text-2);
}
</style>
