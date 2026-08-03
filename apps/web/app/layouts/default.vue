<script setup lang="ts">
import AppSidebar from '../components/AppSidebar.vue'
</script>

<template>
  <div class="studio-shell">
    <AppSidebar />
    <main class="studio-main">
      <slot />
    </main>
  </div>
</template>
