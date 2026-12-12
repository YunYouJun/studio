<script setup lang="ts">
import type { StillMotionEngineHandle } from '../../src/engine'
import type { PoseOverride, StillMotionDirector, StillMotionRig } from '../../src/types'
import { onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import { createStillMotionEngine } from '../../src/engine'

const props = defineProps<{
  rig: StillMotionRig | null
  director: StillMotionDirector | null
  renderRevision: number
}>()

const emit = defineEmits<{
  ready: []
  error: [message: string]
}>()

const canvasEl = useTemplateRef<HTMLCanvasElement>('canvas')
const engine = shallowRef<StillMotionEngineHandle | null>(null)
const loading = shallowRef(false)

async function initEngine() {
  if (!canvasEl.value || !props.rig || !props.director)
    return
  loading.value = true
  engine.value?.destroy()
  engine.value = null
  try {
    const instance = await createStillMotionEngine(canvasEl.value, props.rig, props.director, '/asset')
    engine.value = instance
    emit('ready')
  }
  catch (err) {
    emit('error', err instanceof Error ? err.message : '初始化 WebGL2 引擎失败')
  }
  finally {
    loading.value = false
  }
}

watch(
  () => [props.rig, props.renderRevision] as const,
  () => {
    void initEngine()
  },
  { immediate: true },
)

watch(
  () => props.director,
  (next) => {
    if (next && engine.value)
      engine.value.updateDirector(next)
  },
  { deep: true },
)

function renderAt(t: number, poseOverride?: PoseOverride) {
  engine.value?.renderAt(t, poseOverride)
}

onBeforeUnmount(() => {
  engine.value?.destroy()
  engine.value = null
})

defineExpose({ renderAt })
</script>

<template>
  <div class="stage-frame">
    <canvas ref="canvas" width="1080" height="1440" />
    <div v-if="loading" class="stage-loading">
      正在加载分层纹理与 3D 着色器…
    </div>
  </div>
</template>

<style scoped>
.stage-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  max-height: 76vh;
  margin: 0 auto;
  border-radius: var(--ylf-radius-md) var(--ylf-radius-md) 0 0;
  overflow: hidden;
  background: var(--ylf-c-stage);
}
canvas {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
}
.stage-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: var(--ylf-c-stage);
  color: var(--ylf-glass-hud-text);
  font-size: 13px;
}
</style>
