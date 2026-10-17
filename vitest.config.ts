import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      // Mirror Nuxt's `#shared` alias so app modules resolve the same files under Vitest and in the build.
      '#shared': fileURLToPath(new URL('./apps/web/shared', import.meta.url)),
    },
  },
})
