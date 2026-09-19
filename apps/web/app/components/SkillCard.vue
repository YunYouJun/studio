<script setup lang="ts">
import type { SkillRecipe } from '@yunyoujun/studio-core'

interface Props {
  index: number
  recipe: SkillRecipe
}

const props = defineProps<Props>()
</script>

<template>
  <article class="skill-card">
    <header class="skill-head">
      <span class="skill-sequence">S{{ String(props.index + 1).padStart(2, '0') }}</span>
      <span class="skill-availability" :class="props.recipe.availability">
        {{ props.recipe.availability === 'ready' ? '已有配方' : '规划中' }}
      </span>
    </header>
    <h2>{{ props.recipe.title }}</h2>
    <p class="skill-description">
      {{ props.recipe.description }}
    </p>
    <div class="skill-trigger">
      <span class="utility-label">Trigger</span>
      <p>{{ props.recipe.trigger }}</p>
    </div>
    <div class="skill-io">
      <div>
        <span class="utility-label">Input</span>
        <ul>
          <li v-for="input in props.recipe.inputs" :key="input">
            {{ input }}
          </li>
        </ul>
      </div>
      <div>
        <span class="utility-label">Receipt</span>
        <ul>
          <li v-for="output in props.recipe.outputs" :key="output">
            {{ output }}
          </li>
        </ul>
      </div>
    </div>
  </article>
</template>
