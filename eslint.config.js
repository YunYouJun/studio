// @ts-check
import antfu from '@antfu/eslint-config'
import nuxt from './apps/web/.nuxt/eslint.config.mjs'

export default antfu({
  type: 'app',
  unocss: true,
  vue: true,
  ignores: [
    '**/.nuxt/**',
    '**/.output/**',
    '**/dist/**',
  ],
}).append(nuxt())
