<script setup lang="ts">
import type { Campaign, RecordingOperation, RecordingRole, RecordingTake } from '@yunyoujun/studio-core'
import { Check, CheckCircle2, Copy, FileAudio2, FileVideo2, SlidersHorizontal, Sparkles, Undo2 } from '@lucide/vue'
import { $fetch } from 'ofetch'
import { NuxtLink } from '#components'
import { computed, shallowRef } from '#imports'
import { getApiErrorMessage } from '../../utils/api-errors'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import RecordingTakeUpload from './RecordingTakeUpload.vue'

interface Props {
  campaign: Campaign
}

interface Emits {
  changed: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const pendingTakeId = shallowRef('')
const copiedTakeId = shallowRef('')
const errorMessage = shallowRef('')
const takes = computed(() => props.campaign.recording?.takes ?? [])

const roleLabels: Record<RecordingRole, string> = {
  camera: '真人出镜',
  narration: '真人旁白',
  screen: '网站录屏',
}

const operationLabels: Record<RecordingOperation, string> = {
  compose: '合成',
  denoise: '降噪',
  normalize: '响度校正',
  proxy: '代理转码',
  transcribe: '字幕转写',
  trim: '停顿剪辑',
}

function isSelected(take: RecordingTake): boolean {
  return props.campaign.recording?.selectedByRole[take.role] === take.id
}

function formatDuration(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000)
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

function qualitySummary(take: RecordingTake): string[] {
  const values: string[] = []
  if (take.quality.sampleRateHz)
    values.push(`${take.quality.sampleRateHz / 1000} kHz`)
  if (take.quality.channels)
    values.push(`${take.quality.channels} ch`)
  if (take.quality.integratedLufs !== undefined)
    values.push(`${take.quality.integratedLufs} LUFS`)
  if (take.quality.truePeakDbtp !== undefined)
    values.push(`${take.quality.truePeakDbtp} dBTP`)
  if (take.quality.width && take.quality.height)
    values.push(`${take.quality.width}×${take.quality.height}`)
  if (take.quality.frameRate)
    values.push(`${take.quality.frameRate} fps`)
  return values
}

function buildProcessPrompt(takeId: string): string {
  return `处理录音 ${takeId}，保留原件，返回技术检查与处理回执；不要自动选用或发布`
}

async function copyProcessPrompt(takeId: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(buildProcessPrompt(takeId))
    copiedTakeId.value = takeId
  }
  catch {
    errorMessage.value = '无法写入剪贴板，请手动复制提示语。'
  }
}

async function setSelected(take: RecordingTake, selected: boolean): Promise<void> {
  pendingTakeId.value = take.id
  errorMessage.value = ''
  try {
    await $fetch(`/api/campaigns/${props.campaign.id}/recordings/${encodeURIComponent(take.id)}`, {
      body: {
        expectedRevision: props.campaign.revision,
        selected,
      },
      method: 'PATCH',
    })
    emit('changed')
  }
  catch (error) {
    errorMessage.value = getApiErrorMessage(error)
  }
  finally {
    pendingTakeId.value = ''
  }
}
</script>

<template>
  <div class="recording-workspace">
    <NuxtLink :to="`/campaigns/${encodeURIComponent(props.campaign.id)}?tab=recording-script`">
      打开本期真人提词 →
    </NuxtLink>
    <RecordingTakeUpload :key="props.campaign.id" :campaign="props.campaign" @changed="emit('changed')" />
    <ol class="recording-flow" aria-label="真人录制处理流程">
      <li><span>01</span><strong>原始录制</strong><small>Drive 冻结源文件</small></li>
      <li><span>02</span><strong>技术处理</strong><small>体检、降噪与剪辑</small></li>
      <li><span>03</span><strong>人工选择</strong><small>A/B 试听或预览</small></li>
      <li><span>04</span><strong>待审合成</strong><small>替换轨道，不自动发布</small></li>
    </ol>

    <div v-if="takes.length" class="recording-takes">
      <article v-for="take in takes" :key="take.id" :class="{ selected: isSelected(take) }">
        <header>
          <div class="recording-take-title">
            <FileAudio2 v-if="take.role === 'narration'" :size="18" />
            <FileVideo2 v-else :size="18" />
            <div>
              <strong>{{ take.id }}</strong>
              <span>{{ roleLabels[take.role] }} · {{ formatDuration(take.durationMs) }}</span>
            </div>
          </div>
          <div class="recording-take-state">
            <Badge :variant="take.status === 'ready' ? 'success' : take.status === 'processed' ? 'signal' : 'muted'">
              {{ take.status === 'ready' ? '技术就绪' : take.status === 'processed' ? '等待复核' : '原始 Take' }}
            </Badge>
            <Badge v-if="isSelected(take)" variant="signal">
              当前使用
            </Badge>
          </div>
        </header>

        <div class="recording-asset-chain">
          <div><span>RAW</span><code>{{ take.originalAssetId }}</code></div>
          <i aria-hidden="true">→</i>
          <div><span>EDIT</span><code>{{ take.processedAssetId || '保留原始素材' }}</code></div>
        </div>

        <div v-if="take.role === 'narration'" class="recording-audio-preview">
          <template v-for="assetId in [take.originalAssetId, take.processedAssetId].filter(Boolean)" :key="assetId">
            <label v-if="assetId && /^[a-z0-9][\w.:-]{0,159}$/iu.test(assetId)">
              {{ assetId === take.originalAssetId ? '原始录音' : '处理后录音' }}
              <audio
                controls
                preload="none"
                :aria-label="`${take.id} ${assetId === take.originalAssetId ? '原始录音' : '处理后录音'}`"
                :src="`/api/drive/items/${encodeURIComponent(assetId)}/download`"
              />
            </label>
          </template>
          <div v-if="take.status === 'captured'" class="recording-next-prompt">
            <p>
              下一步：在本期 Codex 工作区请求「{{ buildProcessPrompt(take.id) }}」。
            </p>
            <Button type="button" size="sm" variant="outline" @click="copyProcessPrompt(take.id)">
              <Check v-if="copiedTakeId === take.id" :size="14" />
              <Copy v-else :size="14" />
              {{ copiedTakeId === take.id ? '已复制指令' : '复制指令' }}
            </Button>
          </div>
        </div>

        <div v-if="take.operations.length" class="recording-operations">
          <SlidersHorizontal :size="15" />
          <span v-for="operation in take.operations" :key="operation">{{ operationLabels[operation] }}</span>
        </div>

        <div class="recording-quality">
          <span v-for="quality in qualitySummary(take)" :key="quality">{{ quality }}</span>
          <span v-if="take.transcriptRef">字幕时间轴已绑定</span>
          <span v-if="take.processorReceipt">处理回执已固定</span>
        </div>

        <ul v-if="take.warnings.length" class="recording-warnings">
          <li v-for="warning in take.warnings" :key="warning">
            {{ warning }}
          </li>
        </ul>

        <footer>
          <p>{{ isSelected(take) ? '此 Take 会作为下一次非破坏性剪辑与合成的输入。' : '选择只更新工程引用，不会删除其他 Take 或触发发布。' }}</p>
          <Button
            v-if="isSelected(take)"
            :disabled="pendingTakeId === take.id"
            size="sm"
            variant="outline"
            @click="setSelected(take, false)"
          >
            <Undo2 :size="15" />取消选择
          </Button>
          <Button
            v-else
            :disabled="take.status !== 'ready' || pendingTakeId === take.id"
            size="sm"
            @click="setSelected(take, true)"
          >
            <CheckCircle2 :size="15" />选为当前 Take
          </Button>
        </footer>
      </article>
    </div>

    <div v-else class="recording-empty">
      <Sparkles :size="20" />
      <strong>尚未导入真人录制 Take</strong>
      <p>使用上方入口导入 iPhone 录音；技术处理完成后，可在这里对比试听并选用。</p>
    </div>

    <p v-if="errorMessage" class="form-error" role="alert">
      {{ errorMessage }}
    </p>
  </div>
</template>

<style scoped>
.recording-audio-preview { display: grid; gap: 12px; }
.recording-audio-preview label { display: grid; gap: 6px; }
.recording-audio-preview audio { width: 100%; }
.recording-next-prompt { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.recording-next-prompt p { margin: 0; font-size: var(--text-xs); color: var(--ink-soft); }
</style>
