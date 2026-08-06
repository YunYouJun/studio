<script setup lang="ts">
import type { Campaign } from '@yunyoujun/studio-core'
import AssetReferenceForm from './AssetReferenceForm.vue'
import AssetReferenceList from './AssetReferenceList.vue'

interface Props {
  campaigns: Campaign[]
}

interface Emits {
  changed: []
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()
</script>

<template>
  <div class="asset-workspace">
    <AssetReferenceForm :campaigns="props.campaigns" @attached="emit('changed')" />
    <AssetReferenceList :campaigns="props.campaigns" />
  </div>
</template>
