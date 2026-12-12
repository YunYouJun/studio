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
    '**/__pycache__/**',
    '**/.venv/**',
    '**/.pytest_cache/**',
    'docs/.vitepress/cache/**',
    'docs/.vitepress/dist/**',
  ],
}).append(nuxt(), {
  files: [
    'docs/.vitepress/theme/**/*.vue',
    'packages/xiaoyun-motion/preview/**/*.vue',
    'packages/still-motion/preview/**/*.vue',
  ],
  rules: {
    // Standalone docs and preview viewers use YunLeFun tokens and component styles, without UnoCSS.
    'unocss/order': 'off',
    'unocss/order-attributify': 'off',
  },
}, {
  files: [
    'apps/web/app/**/*.vue',
    'packages/still-motion/preview/**/*.vue',
    'packages/xiaoyun-motion/preview/**/*.vue',
  ],
  ignores: [
    'apps/web/app/components/ui/**',
    'apps/web/app/components/recordings/RecordingSlider.vue',
    'packages/still-motion/preview/components/WorkbenchSlider.vue',
    'packages/xiaoyun-motion/preview/components/MotionSlider.vue',
  ],
  rules: {
    'no-restricted-imports': ['error', {
      paths: [{
        name: 'reka-ui',
        message: 'Import UI primitives from \'@yunlefun/vue\' instead of \'reka-ui\' directly (compose \'reka-ui\' only in dedicated wrapper components when \'@yunlefun/vue\' lacks the primitive).',
      }],
    }],
  },
}, {
  files: ['packages/xiaoyun-motion/src/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [{
        group: ['**/preview/**', '../preview/**'],
        message: 'Interactive preview clock/UI must not be imported into the HyperFrames compiler or runtime.',
      }],
    }],
  },
}, {
  files: ['apps/web/app/**/*.{ts,vue}'],
  rules: {
    'no-restricted-globals': ['error', {
      name: '$fetch',
      message: 'Import \'$fetch\' explicitly from \'ofetch\' instead of relying on Nuxt globals.',
    }],
  },
})
