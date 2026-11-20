import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { resolveStudioRuntimeDefaults } from './config/studio-runtime'
import { STUDIO_THEME_COLORS, STUDIO_THEME_STORAGE_KEY } from './shared/theme'

const studioRequire = createRequire(import.meta.url)
const cloudbaseServerEntry = studioRequire.resolve('@cloudbase/js-sdk')
const websocketServerEntry = fileURLToPath(import.meta.resolve('ws'))
const websocketCommonJsEntry = studioRequire.resolve('ws')
const studioRepositoryRoot = fileURLToPath(new URL('../..', import.meta.url))
const studioLocalMode = process.env.NUXT_STUDIO_LOCAL_CODEX === 'true' && process.env.NODE_ENV !== 'production'
const studioRuntime = resolveStudioRuntimeDefaults({
  appOrigin: process.env.NUXT_PUBLIC_APP_ORIGIN,
  devAuth: process.env.NUXT_STUDIO_DEV_AUTH,
  nodeEnvironment: process.env.NODE_ENV,
})
const studioThemeInitScript = `(() => { try { const stored = localStorage.getItem('${STUDIO_THEME_STORAGE_KEY}'); const theme = stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; document.documentElement.dataset.theme = theme; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '${STUDIO_THEME_COLORS.dark}' : '${STUDIO_THEME_COLORS.light}'); } catch {} })()`

export default defineNuxtConfig({
  modules: [
    'nuxt-auth-utils',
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
        { name: 'theme-color', content: STUDIO_THEME_COLORS.light },
        { name: 'description', content: '云游君的私有创作运营工作台' },
      ],
      script: [
        { innerHTML: studioThemeInitScript },
      ],
    },
  },

  css: ['~/assets/main.css'],

  runtimeConfig: {
    studioCloudbaseEnvId: process.env.NUXT_STUDIO_CLOUDBASE_ENV_ID ?? process.env.NUXT_PUBLIC_CLOUDBASE_ENV_ID ?? '',
    studioContentBranch: process.env.NUXT_STUDIO_CONTENT_BRANCH ?? 'main',
    studioContentConnectionStatePath: process.env.NUXT_STUDIO_CONTENT_CONNECTION_STATE_PATH ?? resolve(studioRepositoryRoot, '.studio/content-connection.json'),
    studioContentDriver: process.env.NUXT_STUDIO_CONTENT_DRIVER ?? (process.env.NODE_ENV === 'production' ? 'github' : 'local'),
    studioContentRepository: process.env.NUXT_STUDIO_CONTENT_REPOSITORY ?? '',
    studioContentOwnerUid: process.env.NUXT_STUDIO_CONTENT_OWNER_UID ?? process.env.NUXT_STUDIO_AUTOMATION_USER_ID ?? '',
    studioContentRepositoryPath: process.env.NUXT_STUDIO_CONTENT_REPOSITORY_PATH ?? resolve(studioRepositoryRoot, '.studio/content'),
    studioDevAuth: String(studioRuntime.devAuthEnabled),
    studioDevUserId: process.env.NUXT_STUDIO_DEV_USER_ID ?? '',
    studioFeishuBotWebhookUrl: process.env.NUXT_STUDIO_FEISHU_BOT_WEBHOOK_URL ?? '',
    studioCreativeDriver: 'disabled',
    studioCreativeOwnerUid: '',
    studioFeishuAppId: '',
    studioFeishuAppSecret: '',
    studioFeishuBaseToken: '',
    studioFeishuProjectsTableId: '',
    studioFeishuTopicsTableId: '',
    studioGithubToken: process.env.NUXT_STUDIO_GITHUB_TOKEN ?? '',
    studioGithubAppId: process.env.NUXT_STUDIO_GITHUB_APP_ID ?? '',
    studioGithubInstallationId: process.env.NUXT_STUDIO_GITHUB_INSTALLATION_ID ?? '',
    studioGithubPrivateKey: process.env.NUXT_STUDIO_GITHUB_PRIVATE_KEY ?? '',
    studioGithubPrivateKeyPart1: process.env.NUXT_STUDIO_GITHUB_PRIVATE_KEY_PART1 ?? '',
    studioGithubPrivateKeyPart2: process.env.NUXT_STUDIO_GITHUB_PRIVATE_KEY_PART2 ?? '',
    studioGithubWebhookSecret: process.env.NUXT_STUDIO_GITHUB_WEBHOOK_SECRET ?? '',
    studioLocalCodex: process.env.NUXT_STUDIO_LOCAL_CODEX ?? 'false',
    studioLocalOrigin: process.env.NUXT_STUDIO_LOCAL_ORIGIN ?? 'http://localhost:3000',
    studioRepositoryRoot: process.env.NUXT_STUDIO_REPOSITORY_ROOT ?? studioRepositoryRoot,
    studioStorageDriver: process.env.NUXT_STUDIO_STORAGE_DRIVER ?? (process.env.NODE_ENV === 'production' ? 'cloudbase' : 'memory'),
    studioReadOnly: process.env.NUXT_STUDIO_READ_ONLY ?? 'false',
    studioAllowedUserIds: process.env.NUXT_STUDIO_ALLOWED_USER_IDS ?? '',
    studioAutomationToken: process.env.NUXT_STUDIO_AUTOMATION_TOKEN ?? '',
    studioAutomationUserId: process.env.NUXT_STUDIO_AUTOMATION_USER_ID ?? '',
    studioDriveApiBase: process.env.NUXT_STUDIO_DRIVE_API_BASE ?? 'https://drive.yunle.fun/api/v1',
    studioDriveConsumerCredential: process.env.NUXT_STUDIO_DRIVE_CONSUMER_CREDENTIAL ?? '',
    studioDriveSpaceId: process.env.NUXT_STUDIO_DRIVE_SPACE_ID ?? 'spc_studio',
    studioXClientId: process.env.NUXT_STUDIO_X_CLIENT_ID ?? '',
    studioXClientSecret: process.env.NUXT_STUDIO_X_CLIENT_SECRET ?? '',
    studioXRefreshToken: process.env.NUXT_STUDIO_X_REFRESH_TOKEN ?? '',
    studioSsoClientId: process.env.NUXT_STUDIO_SSO_CLIENT_ID ?? 'studio-web',
    studioSsoIssuer: process.env.NUXT_STUDIO_SSO_ISSUER ?? 'https://www.yunle.fun',
    studioSsoJwksUrl: process.env.NUXT_STUDIO_SSO_JWKS_URL ?? 'https://api.yunle.fun/sso-ticket',
    session: {
      maxAge: 60 * 60 * 24 * 14,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: studioRuntime.production,
      },
    },
    public: {
      appOrigin: studioRuntime.appOrigin,
      cloudbaseEnvId: process.env.NUXT_PUBLIC_CLOUDBASE_ENV_ID ?? '',
      cloudStackOrigin: process.env.NUXT_PUBLIC_CLOUD_STACK_ORIGIN ?? 'https://cms.yunle.fun',
      coverEditorOrigin: process.env.NUXT_PUBLIC_COVER_EDITOR_ORIGIN ?? 'https://dao.yunle.fun',
      driveOrigin: process.env.NUXT_PUBLIC_DRIVE_ORIGIN ?? 'https://drive.yunle.fun',
      ssoClientId: process.env.NUXT_PUBLIC_SSO_CLIENT_ID ?? 'studio-web',
      ssoExchangeUrl: process.env.NUXT_PUBLIC_SSO_EXCHANGE_URL ?? 'https://api.yunle.fun/sso-ticket',
      ssoOrigin: process.env.NUXT_PUBLIC_SSO_ORIGIN ?? 'https://www.yunle.fun',
      ssoRedirectUri: process.env.NUXT_PUBLIC_SSO_REDIRECT_URI ?? 'https://studio.yunyoujun.cn/',
      studioDevAuthEnabled: studioRuntime.devAuthEnabled,
      studioLocalCodexEnabled: process.env.NUXT_STUDIO_LOCAL_CODEX === 'true' && !studioRuntime.production,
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
    experimental: {
      legacyExternals: studioRuntime.production,
    },
    externals: {
      external: [
        '@cloudbase/js-sdk',
        'ws',
      ],
      inline: [
        'fnv1a-64',
        // Legacy externals matches bare imports. The renderer needs Nitro's generated manifest.
        'nuxt/internal',
        'object-identity',
        'perfect-debounce',
      ],
      traceInclude: [cloudbaseServerEntry, websocketServerEntry, websocketCommonJsEntry],
    },
    imports: false,
    preset: 'node-server',
    storage: {
      studio: studioLocalMode
        ? { base: resolve(studioRepositoryRoot, '.studio/control'), driver: 'fs' }
        : { driver: 'memory' },
    },
    routeRules: {
      '/api/**': {
        headers: {
          'cache-control': 'no-store',
        },
      },
    },
  },

  vite: {
    resolve: {
      // The app and YunLeFun components share Reka UI in the server bundle.
      dedupe: ['reka-ui'],
    },
    optimizeDeps: {
      // Prebundle client dependencies that are only reached through async pages or SSO. Discovering them on the
      // first request re-optimizes mid-load; the stale page chunk then 504s and hydration falls back to a placeholder.
      include: [
        '@cloudbase/js-sdk/app',
        '@cloudbase/js-sdk/auth',
        '@lucide/vue',
        '@yunlefun/sso',
        '@yunlefun/sso/browser',
        'class-variance-authority',
        'clsx',
        'cos-js-sdk-v5',
        'reka-ui',
        'tailwind-merge',
        'zod',
      ],
    },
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
