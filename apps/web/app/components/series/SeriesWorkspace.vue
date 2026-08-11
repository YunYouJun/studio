<script setup lang="ts">
import type { Campaign, ContentSeries } from '@yunyoujun/studio-core'
import { LibraryBig } from '@lucide/vue'
import { computed, shallowRef, watch } from '#imports'
import SeriesDetail from './SeriesDetail.vue'

interface Props {
  campaigns: Campaign[]
  series: ContentSeries[]
}

const props = defineProps<Props>()
const selectedSeriesId = shallowRef(props.series[0]?.id ?? '')
const selectedSeries = computed(() => props.series.find(item => item.id === selectedSeriesId.value))

watch(() => props.series, (series) => {
  if (!series.some(item => item.id === selectedSeriesId.value))
    selectedSeriesId.value = series[0]?.id ?? ''
})
</script>

<template>
  <section v-if="props.series.length" class="series-workspace">
    <aside class="series-selector">
      <header><span class="utility-label">Series registry</span><strong>{{ String(props.series.length).padStart(2, '0') }}</strong></header>
      <button
        v-for="(item, index) in props.series"
        :key="item.id"
        class="focus-ring"
        :class="{ selected: item.id === selectedSeriesId }"
        type="button"
        @click="selectedSeriesId = item.id"
      >
        <span>{{ String(index + 1).padStart(2, '0') }}</span>
        <div><strong>{{ item.title }}</strong><p>{{ item.tagline }}</p></div>
      </button>
    </aside>

    <SeriesDetail
      v-if="selectedSeries"
      :campaigns="props.campaigns"
      :series="selectedSeries"
    />
  </section>
  <section v-else class="series-zero-state">
    <LibraryBig :size="28" />
    <div><span class="utility-label">No series registered</span><h2>建立一个长期内容承诺。</h2><p>专栏负责定位和默认平台，具体一期仍由内容项目推进。</p></div>
  </section>
</template>

<style scoped>
.series-workspace {
  display: grid;
  align-items: start;
  gap: 20px;
  grid-template-columns: 260px minmax(0, 1fr);
}

.series-selector {
  position: sticky;
  top: 92px;
  border: 1px solid var(--line);
  background: var(--paper-deep);
}

.series-selector header,
.series-selector button {
  display: grid;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 16px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: transparent;
  text-align: left;
  grid-template-columns: auto minmax(0, 1fr);
}

.series-selector header {
  grid-template-columns: 1fr auto;
}

.series-selector header strong,
.series-selector button > span {
  color: var(--interactive);
  font-family: 'IBM Plex Mono', monospace;
}

.series-selector button {
  cursor: pointer;
}

.series-selector button:last-child {
  border-bottom: 0;
}

.series-selector button.selected {
  background: rgb(var(--interactive-rgb) / 0.09);
  box-shadow: inset 2px 0 var(--interactive);
}

.series-selector button p {
  margin: 5px 0 0;
  overflow: hidden;
  color: var(--ink-soft);
  font-size: 0.78rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.series-zero-state {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  padding: 42px;
  border: 1px dashed var(--line-strong);
  color: var(--ink-soft);
}

.series-zero-state h2,
.series-zero-state p {
  margin: 0;
}

.series-zero-state h2 {
  margin-top: 8px;
  color: var(--ink);
}

.series-zero-state p {
  margin-top: 8px;
}

@media (max-width: 900px) {
  .series-workspace {
    grid-template-columns: 1fr;
  }

  .series-selector {
    position: static;
  }
}
</style>
