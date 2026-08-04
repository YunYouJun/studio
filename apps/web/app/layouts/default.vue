<script setup lang="ts">
import AppMenubar from '../components/AppMenubar.vue'
</script>

<template>
  <div class="studio-shell">
    <AppMenubar />
    <main class="studio-main">
      <slot />
    </main>
  </div>
</template>
