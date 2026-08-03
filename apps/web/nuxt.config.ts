export default defineNuxtConfig({
  modules: [
    '@unocss/nuxt',
    '@nuxt/eslint',
  ],

  components: {
    dirs: [],
  },

  imports: {
    autoImport: false,
  },

  devtools: {
    enabled: true,
  },

  app: {
    head: {
      htmlAttrs: {
        lang: 'zh-CN',
      },
      titleTemplate: '%s · YunYouJun Studio',
      meta: [
        { name: 'theme-color', content: '#eef1ff' },
        { name: 'description', content: '云游君的私有创作运营工作台' },
      ],
    },
  },

  css: ['~/assets/main.css'],

  build: {
    transpile: ['@yunyoujun/studio-core'],
  },

  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: '2026-08-03',

  nitro: {
    imports: false,
  },

  eslint: {
    config: {
      standalone: false,
      nuxt: {
        sortConfigKeys: true,
      },
    },
  },
})
