<script setup lang="ts">
import type { Campaign, CampaignPublicationWave, PlatformId } from '@yunyoujun/studio-core'
import { ListOrdered, Save } from '@lucide/vue'
import { PLATFORM_IDS, PLATFORM_LABELS } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { computed, reactive, watch } from '#imports'
import { useWorkbenchMutation } from '../../composables/useWorkbenchMutation'
import PlatformLabel from '../PlatformLabel.vue'
import { Button } from '../ui/button'
import { Checkbox } from '../ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'

interface Props {
  campaign: Campaign
}

interface Emits {
  saved: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
const open = defineModel<boolean>('open', { required: true })
const platformWaves = reactive<Partial<Record<PlatformId, number>>>({})
const waveChoices = PLATFORM_IDS.map((_, index) => index + 1)
const { errorMessage, pending, run } = useWorkbenchMutation()

const selectedPlatforms = computed(() => PLATFORM_IDS.filter(platform => platformWaves[platform] !== undefined))
const canSubmit = computed(() => selectedPlatforms.value.length > 0)

watch(open, (isOpen) => {
  if (!isOpen)
    return

  for (const platform of PLATFORM_IDS)
    delete platformWaves[platform]
  props.campaign.publicationQueue?.forEach((wave, waveIndex) => {
    wave.platforms.forEach((platform) => {
      platformWaves[platform] = waveIndex + 1
    })
  })
  if (!props.campaign.publicationQueue) {
    props.campaign.targetPlatforms.forEach((platform, index) => {
      platformWaves[platform] = index + 1
    })
  }
}, { immediate: true })

function isPublished(platform: PlatformId): boolean {
  return props.campaign.publications.find(publication => publication.platform === platform)?.status === 'published'
}

function setPlatform(platform: PlatformId, enabled: boolean): void {
  if (!enabled) {
    if (!isPublished(platform))
      delete platformWaves[platform]
    return
  }
  if (platformWaves[platform] !== undefined)
    return

  const usedWaves = Object.values(platformWaves)
  platformWaves[platform] = usedWaves.length ? Math.max(...usedWaves) + 1 : 1
}

function buildPublicationQueue(): CampaignPublicationWave[] {
  const waveNumbers = [...new Set(Object.values(platformWaves))].sort((left, right) => left - right)
  return waveNumbers.map((waveNumber, index) => {
    const platforms = PLATFORM_IDS.filter(platform => platformWaves[platform] === waveNumber)
    const previous = props.campaign.publicationQueue?.find(wave => (
      wave.platforms.length === platforms.length
      && wave.platforms.every((platform, platformIndex) => platform === platforms[platformIndex])
    ))
    return {
      id: previous?.id ?? `wave-${index + 1}-${platforms.join('-')}`,
      label: previous?.label ?? `${index + 1}. ${platforms.map(platform => PLATFORM_LABELS[platform]).join(' / ')}`,
      platforms,
    }
  })
}

async function submit(): Promise<void> {
  const result = await run(() => $fetch(`/api/campaigns/${props.campaign.id}/distribution`, {
    body: {
      expectedRevision: props.campaign.revision,
      publicationQueue: buildPublicationQueue(),
    },
    method: 'PUT',
  }))
  if (!result)
    return

  open.value = false
  emit('saved')
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="publication-queue-dialog">
      <DialogHeader>
        <span class="dialog-signal"><ListOrdered :size="17" /></span>
        <DialogTitle>调整发布队列</DialogTitle>
        <DialogDescription>相同波次的平台可并行准备；后续波次必须等待之前的平台登记发布链接。已发布平台不能移除。</DialogDescription>
      </DialogHeader>

      <form class="studio-form" @submit.prevent="submit">
        <div class="queue-platform-list">
          <label v-for="platform in PLATFORM_IDS" :key="platform" class="queue-platform-option">
            <Checkbox
              :disabled="isPublished(platform)"
              :model-value="platformWaves[platform] !== undefined"
              @update:model-value="value => setPlatform(platform, value === true)"
            />
            <PlatformLabel :platform="platform" />
            <select
              v-if="platformWaves[platform] !== undefined"
              v-model="platformWaves[platform]"
              :aria-label="`${PLATFORM_LABELS[platform]} 发布波次`"
              class="ui-select focus-ring"
            >
              <option v-for="wave in waveChoices" :key="wave" :value="wave">
                Wave {{ String(wave).padStart(2, '0') }}
              </option>
            </select>
            <small v-if="isPublished(platform)">已发布</small>
          </label>
        </div>

        <p v-if="errorMessage" class="form-error" role="alert">
          {{ errorMessage }}
        </p>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="open = false">
            取消
          </Button>
          <Button type="submit" :disabled="pending || !canSubmit">
            <Save :size="16" />{{ pending ? '正在更新队列' : '保存发布队列' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.queue-platform-list {
  display: grid;
  gap: 8px;
}

.queue-platform-option {
  display: grid;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface-subtle);
  grid-template-columns: auto minmax(150px, 1fr) minmax(116px, 0.45fr) auto;
}

.queue-platform-option small {
  color: var(--ink-faint);
  font-size: 0.6rem;
}

@media (max-width: 560px) {
  .queue-platform-option {
    grid-template-columns: auto 1fr;
  }

  .queue-platform-option .ui-select {
    grid-column: 2;
  }
}
</style>
