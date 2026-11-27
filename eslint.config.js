// @ts-check
import antfu from '@antfu/eslint-config'
import nuxt from './apps/web/.nuxt/eslint.config.mjs'

export default antfu({
  type: 'app',
  unocss: true,
  vue: true,
  rules: {
    'antfu/reasonable-newline': 'off',
    'unicorn/prefer-type-error': 'off',
  },
  ignores: [
    '**/.nuxt/**',
    '**/.output/**',
    '**/dist/**',
  ],
}).append(nuxt(), {
  files: ['packages/xiaoyun-motion/preview/**/*.vue', 'packages/still-motion/preview/**/*.vue'],
  rules: {
    // The standalone viewer uses YunLeFun tokens and component styles, without UnoCSS.
    'unocss/order': 'off',
    'unocss/order-attributify': 'off',
  },
})
