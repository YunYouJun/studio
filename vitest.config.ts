import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Agent worktrees are checked out under .claude/worktrees; don't run their copies of the suite.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
  resolve: {
    alias: {
      // Mirror Nuxt's `#shared` alias so app modules resolve the same files under Vitest and in the build.
      '#shared': fileURLToPath(new URL('./apps/web/shared', import.meta.url)),
    },
  },
})
