<script setup lang="ts">
import type { CampaignArchiveRecord } from '@yunyoujun/studio-core'
import { $fetch } from 'ofetch'
import { shallowRef } from 'vue'
import { getApiErrorMessage } from '../../utils/api-errors'

const props = defineProps<{ archive: CampaignArchiveRecord }>()
const data = shallowRef<{ manifestUrl: string, assets: { assetId: string, label: string, sha256: string, url: string }[] }>()
const pending = shallowRef(false)
const error = shallowRef('')
async function load(event: Event) {
  if (!(event.target as HTMLDetailsElement).open || pending.value || data.value)
    return
  pending.value = true
  try {
    data.value = await $fetch(`/api/campaigns/${props.archive.campaignId}/archives/${props.archive.archiveId}/references`)
    error.value = ''
  }
  catch (cause) {
    error.value = getApiErrorMessage(cause)
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <details @toggle="load">
    <summary>下载文案与素材原件</summary>
    <p v-if="pending" role="status">
      正在核对归档清单…
    </p>
    <p v-else-if="error" role="alert">
      {{ error }}，可收起后展开重试。
    </p>
    <template v-else-if="data">
      <p><a :href="data.manifestUrl">下载归档清单及文稿</a></p>
      <ul>
        <li v-for="asset in data.assets" :key="asset.assetId">
          <a :href="asset.url">{{ asset.label }}</a>
        </li>
      </ul>
    </template>
  </details>
</template>

<style scoped>
details { margin-top: 14px; font-size: 12px; line-height: 1.7; }
summary { cursor: pointer; }
ul { display: grid; gap: 8px; padding-left: 18px; }
a { color: var(--interactive); overflow-wrap: anywhere; text-decoration: underline; text-underline-offset: 3px; }
</style>
