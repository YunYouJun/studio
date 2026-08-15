<script setup lang="ts">
import { computed, shallowRef } from '#imports'

interface Props {
  columns?: number
  rows?: number
  squareSize?: number
}

const props = withDefaults(defineProps<Props>(), {
  columns: 18,
  rows: 8,
  squareSize: 44,
})

const hoveredSquare = shallowRef<number>()
const totalSquares = computed(() => props.columns * props.rows)
const gridWidth = computed(() => props.columns * props.squareSize)
const gridHeight = computed(() => props.rows * props.squareSize)

function getX(index: number): number {
  return (index % props.columns) * props.squareSize
}

function getY(index: number): number {
  return Math.floor(index / props.columns) * props.squareSize
}
</script>

<template>
  <!-- Adapted from Inspira UI; see THIRD_PARTY_NOTICES.md. -->
  <svg
    class="interactive-grid-pattern"
    :viewBox="`0 0 ${gridWidth} ${gridHeight}`"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <rect
      v-for="(_, index) in totalSquares"
      :key="index"
      class="interactive-grid-square"
      :class="{ active: hoveredSquare === index }"
      :height="props.squareSize"
      :width="props.squareSize"
      :x="getX(index)"
      :y="getY(index)"
      @mouseenter="hoveredSquare = index"
      @mouseleave="hoveredSquare = undefined"
    />
  </svg>
</template>

<style scoped>
.interactive-grid-pattern {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.interactive-grid-square {
  fill: transparent;
  stroke: rgb(var(--interactive-rgb) / 0.12);
  transition: fill 720ms ease, stroke 720ms ease;
}

.interactive-grid-square.active {
  fill: rgb(var(--interactive-rgb) / 0.16);
  stroke: rgb(var(--interactive-rgb) / 0.44);
  transition-duration: 90ms;
}

@media (prefers-reduced-motion: reduce) {
  .interactive-grid-square {
    transition: none;
  }
}
</style>
