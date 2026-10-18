import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [vue()],
  resolve: {
    alias: {
      '#shared': fileURLToPath(new URL('../../shared', import.meta.url)),
    },
  },
  build: {
    // Never empty a Campaign preview directory; copy this isolated build into it.
    outDir: '../../dist/teleprompter',
    assetsDir: 'teleprompter-assets',
    emptyOutDir: true,
  },
})
