import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { resolveStudioRuntimeDefaults } from './config/studio-runtime'
import { STUDIO_LOCAL_USER_ID } from './shared/local-user'
import { STUDIO_THEME_COLORS, STUDIO_THEME_STORAGE_KEY } from './shared/theme'

const studioRepositoryRoot = fileURLToPath(new URL('../..', import.meta.url))
const studioStorageDriver = process.env.NUXT_STUDIO_STORAGE_DRIVER === 'memory' ? 'memory' : 'local'
const studioContentDriver = process.env.NUXT_STUDIO_CONTENT_DRIVER === 'memory' ? 'memory' : studioStorageDriver
const studioLocalControlDir = studioStorageDriver === 'local'
  ? (process.env.NUXT_STUDIO_LOCAL_CONTROL_DIR || resolve(studioRepositoryRoot, '.studio/control'))
  : ''
const studioRuntime = resolveStudioRuntimeDefaults({
  appOrigin: process.env.NUXT_PUBLIC_APP_ORIGIN,
  nodeEnvironment: process.env.NODE_ENV,
})
const studioThemeInitScript = `(() => { try { const stored = localStorage.getItem('${STUDIO_THEME_STORAGE_KEY}'); const theme = stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; const root = document.documentElement; const isDark = theme === 'dark'; root.dataset.theme = theme; root.classList.toggle('dark', isDark); root.classList.toggle('ylf-theme-dark', isDark); root.classList.toggle('ylf-theme-light', !isDark); document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '${STUDIO_THEME_COLORS.dark}' : '${STUDIO_THEME_COLORS.light}'); } catch {} })()`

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
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' },
      ],
      meta: [
        { name: 'theme-color', content: STUDIO_THEME_COLORS.light },
        { name: 'description', content: 'YunYouJun Studio 本地优先创作运营工作台' },
      ],
      script: [
        { innerHTML: studioThemeInitScript },
      ],
    },
  },

  css: ['~/assets/main.css'],

  runtimeConfig: {
    studioAuthClientId: 'studio-web',
    studioAuthSubject: '',
    studioAutomationToken: process.env.NUXT_STUDIO_AUTOMATION_TOKEN ?? '',
    studioAutomationUserId: process.env.NUXT_STUDIO_AUTOMATION_USER_ID ?? '',
    studioContentDriver,
    studioCreativeDriver: 'disabled',
    studioCreativeOwnerUid: '',
    studioDriveApiBase: process.env.NUXT_STUDIO_DRIVE_API_BASE ?? 'https://drive.yunle.fun/api/v1',
    studioDriveConsumerCredential: process.env.NUXT_STUDIO_DRIVE_CONSUMER_CREDENTIAL ?? '',
    studioDriveSpaceId: process.env.NUXT_STUDIO_DRIVE_SPACE_ID ?? 'spc_studio',
    studioFeishuAppId: '',
    studioFeishuAppSecret: '',
    studioFeishuBaseToken: '',
    studioFeishuBotWebhookUrl: process.env.NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL ?? '',
    studioFeishuProjectsTableId: '',
    studioFeishuTopicsTableId: '',
    studioGithubToken: process.env.NUXT_STUDIO_GITHUB_TOKEN ?? '',
    studioLocalCodex: process.env.NUXT_STUDIO_LOCAL_CODEX ?? 'false',
    studioLocalControlDir,
    studioLocalOrigin: process.env.NUXT_STUDIO_LOCAL_ORIGIN ?? 'http://localhost:3000',
    studioReadOnly: process.env.NUXT_STUDIO_READ_ONLY ?? 'false',
    studioRepositoryRoot: process.env.NUXT_STUDIO_REPOSITORY_ROOT ?? studioRepositoryRoot,
    studioStorageDriver,
    studioXClientId: process.env.NUXT_STUDIO_X_CLIENT_ID ?? '',
    studioXClientSecret: process.env.NUXT_STUDIO_X_CLIENT_SECRET ?? '',
    studioXRefreshToken: process.env.NUXT_STUDIO_X_REFRESH_TOKEN ?? '',
    public: {
      appOrigin: studioRuntime.appOrigin,
      cloudStackOrigin: process.env.NUXT_PUBLIC_CLOUD_STACK_ORIGIN ?? 'https://cms.yunle.fun',
      coverEditorOrigin: process.env.NUXT_PUBLIC_COVER_EDITOR_ORIGIN ?? 'https://dao.yunle.fun',
      docsOrigin: process.env.NUXT_PUBLIC_DOCS_ORIGIN ?? 'https://studio.yyj.moe',
      driveOrigin: process.env.NUXT_PUBLIC_DRIVE_ORIGIN ?? 'https://drive.yunle.fun',
      studioAuthEnabled: false,
      studioLocalCodexEnabled: process.env.NUXT_STUDIO_LOCAL_CODEX === 'true' && !studioRuntime.production,
      studioUserId: process.env.NUXT_STUDIO_USER_ID || STUDIO_LOCAL_USER_ID,
    },
  },

  build: {
    transpile: ['@yunyoujun/studio-core'],
  },

  future: {
    compatibilityVersion: 4,
  },

  compatibilityDate: '2026-08-03',

  nitro: {
    imports: {
      autoImport: false,
    },
    preset: 'node-server',
    routeRules: {
      '/api/**': {
        headers: {
          'cache-control': 'no-store',
        },
      },
    },
    storage: {
      studio: studioStorageDriver === 'memory'
        ? { driver: 'memory' }
        : { base: studioLocalControlDir, driver: 'fs' },
    },
  },

  vite: {
    optimizeDeps: {
      include: [
        '@lucide/vue',
        'class-variance-authority',
        'clsx',
        'cos-js-sdk-v5',
        'reka-ui',
        'tailwind-merge',
        'zod',
      ],
    },
    resolve: {
      // The app and YunLeFun components share Reka UI in the server bundle.
      dedupe: ['reka-ui'],
    },
  },

  eslint: {
    config: {
      nuxt: {
        sortConfigKeys: true,
      },
      standalone: false,
    },
  },
})
