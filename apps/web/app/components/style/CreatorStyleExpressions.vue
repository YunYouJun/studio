<script setup lang="ts">
import type { CreatorStyleExpressions } from '../../../shared/creator-style-types'

defineProps<{ expressions: CreatorStyleExpressions }>()
const statusLabels = { 'adopted': '已采用', 'ready-for-review': '待审阅', 'candidate': '候选', 'unverified': '待验证' }
</script>

<template>
  <section aria-label="小云角色表情对照">
    <p class="expression-description">
      {{ expressions.description }}
    </p>
    <div class="expression-grid">
      <figure v-for="asset in expressions.assets" :key="asset.id" class="expression-item">
        <div class="expression-stage">
          <img class="expression-image" :src="asset.url" :alt="asset.alt">
        </div>
        <figcaption class="expression-caption">
          <strong>{{ asset.label }}</strong><span class="expression-status">{{ statusLabels[asset.status] }}</span>
          <p class="expression-note">
            {{ asset.note }}
          </p>
        </figcaption>
      </figure>
    </div>
  </section>
</template>

<style scoped>
.expression-description, .expression-note { color: var(--ink-soft); font-size: var(--text-sm); line-height: 1.8; }
.expression-description { margin: 0 0 16px; }
.expression-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.expression-item { margin: 0; min-width: 0; }
.expression-stage { display: grid; place-items: center; aspect-ratio: 3 / 4; padding: 12px; background: #f7fbff; border: 1px solid var(--line); border-radius: var(--radius-control); }
.expression-image { display: block; width: 100%; height: 100%; object-fit: contain; min-height: 0; }
.expression-caption { margin-top: 12px; font-size: var(--text-sm); }
.expression-status { display: block; margin-top: 4px; color: var(--ink-soft); font-size: var(--text-xs); }
.expression-note { margin: 6px 0 0; font-size: var(--text-xs); }
@media (max-width: 600px) { .expression-grid { grid-template-columns: 1fr; gap: 24px; } .expression-stage { max-height: 340px; aspect-ratio: auto; height: 340px; } }
</style>
