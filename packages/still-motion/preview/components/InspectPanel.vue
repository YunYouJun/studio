<script setup lang="ts">
import type { PoseOverride, RigLayer } from '../../src/types'
import { RotateCcw } from '@lucide/vue'
import YlfBadge from '@yunlefun/vue/components/YlfBadge.vue'
import YlfButton from '@yunlefun/vue/components/YlfButton.vue'
import YlfSelect from '@yunlefun/vue/components/YlfSelect.vue'
import YlfSwitch from '@yunlefun/vue/components/YlfSwitch.vue'
import WorkbenchSlider from './WorkbenchSlider.vue'

defineProps<{
  layers: RigLayer[]
  disabled: boolean
}>()

const pose = defineModel<PoseOverride>({ required: true })

const EXPRESSION_OPTIONS = [
  { label: '跟随时间轴自动切换', value: 'auto' },
  { label: '锁定冷静表情（Cool）', value: 'cool' },
  { label: '锁定过载表情（Overdrive）', value: 'overdrive' },
]

function isVisible(id: string): boolean {
  return !pose.value.hiddenLayers.includes(id)
}

function toggleLayer(id: string, visible: boolean): void {
  const hidden = new Set(pose.value.hiddenLayers)
  if (visible)
    hidden.delete(id)
  else
    hidden.add(id)
  pose.value = { ...pose.value, hiddenLayers: [...hidden] }
}

function resetPose(): void {
  pose.value = {
    enabled: false,
    headDeg: 0,
    propDeg: 0,
    expression: 'auto',
    hiddenLayers: [],
  }
}
</script>

<template>
  <div class="inspect-panel">
    <div class="panel-top">
      <label class="switch-row">
        <YlfSwitch v-model="pose.enabled" size="sm" :disabled="disabled" aria-label="开启极限姿态压力测试" />
        <span>开启极限姿态压力测试（±12° 穿帮检查）</span>
      </label>
      <YlfButton size="sm" variant="ghost" :disabled="disabled" @click="resetPose">
        <template #icon>
          <RotateCcw :size="14" aria-hidden="true" />
        </template>
        重置体检姿态
      </YlfButton>
    </div>

    <div class="sliders">
      <div class="control">
        <div class="control-head">
          <span>头部旋转补偿（headDeg）</span>
          <output>{{ pose.headDeg.toFixed(1) }}°</output>
        </div>
        <WorkbenchSlider
          :model-value="[pose.headDeg]"
          :min="-15"
          :max="15"
          :step="0.5"
          :disabled="disabled || !pose.enabled"
          label="头部旋转角度"
          @update:model-value="pose = { ...pose, headDeg: $event[0] }"
        />
      </div>

      <div class="control">
        <div class="control-head">
          <span>武器 / 手臂倾斜（propDeg）</span>
          <output>{{ pose.propDeg.toFixed(1) }}°</output>
        </div>
        <WorkbenchSlider
          :model-value="[pose.propDeg]"
          :min="-15"
          :max="15"
          :step="0.5"
          :disabled="disabled || !pose.enabled"
          label="武器旋转角度"
          @update:model-value="pose = { ...pose, propDeg: $event[0] }"
        />
      </div>

      <div class="control">
        <label for="pose-expr" class="control-head"><span>测试表情状态</span></label>
        <YlfSelect
          id="pose-expr"
          :model-value="pose.expression"
          :options="EXPRESSION_OPTIONS"
          :disabled="disabled || !pose.enabled"
          size="sm"
          @update:model-value="pose = { ...pose, expression: ($event as PoseOverride['expression']) || 'auto' }"
        />
      </div>
    </div>

    <div class="layers-box">
      <div class="layers-head">
        <span>图层开关与绘制层级（{{ layers.length }} 层）</span>
      </div>
      <div class="layers-list">
        <div v-for="layer in [...layers].sort((a, b) => a.renderOrder - b.renderOrder)" :key="layer.id" class="layer-item">
          <div class="layer-meta">
            <strong>{{ layer.id }}</strong>
            <div class="layer-tags">
              <YlfBadge variant="neutral">
                z {{ layer.renderOrder }}
              </YlfBadge>
              <YlfBadge variant="neutral">
                {{ layer.parent }}
              </YlfBadge>
              <YlfBadge v-if="layer.softChain" variant="info" appearance="soft">
                弹簧
              </YlfBadge>
            </div>
          </div>
          <YlfSwitch
            :model-value="isVisible(layer.id)"
            size="sm"
            :disabled="disabled"
            :aria-label="`显示图层 ${layer.id}`"
            @update:model-value="toggleLayer(layer.id, $event)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.inspect-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.panel-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.switch-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.sliders {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px;
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-c-bg-soft, rgba(148, 163, 184, 0.08));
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
  color: var(--ylf-c-text);
  font-weight: 600;
}
.layers-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.layers-head {
  font-size: 12px;
  font-weight: 600;
  color: var(--ylf-c-text-2);
}
.layers-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 290px;
  overflow-y: auto;
  padding-right: 4px;
}
.layer-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--ylf-c-border);
  border-radius: var(--ylf-radius-sm);
  background: var(--ylf-c-surface);
}
.layer-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
}
.layer-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
</style>
