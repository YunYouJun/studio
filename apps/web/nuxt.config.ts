import process from 'node:process'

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
        { name: 'theme-color', content: '#eef1ff' },
        { name: 'description', content: '云游君的私有创作运营工作台' },
      ],
    },
  },

  css: ['~/assets/main.css'],

  runtimeConfig: {
    studioAllowedUserIds: process.env.NUXT_STUDIO_ALLOWED_USER_IDS ?? '',
    studioSsoClientId: process.env.NUXT_STUDIO_SSO_CLIENT_ID ?? 'studio-web',
    studioSsoIssuer: process.env.NUXT_STUDIO_SSO_ISSUER ?? 'https://www.yunle.fun',
    studioSsoJwksUrl: process.env.NUXT_STUDIO_SSO_JWKS_URL ?? 'https://api.yunle.fun/sso-ticket',
    session: {
      password: process.env.NUXT_SESSION_PASSWORD ?? '',
      maxAge: 60 * 60 * 24 * 14,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      },
    },
    public: {
      appOrigin: process.env.NUXT_PUBLIC_APP_ORIGIN ?? 'https://studio.yunyoujun.cn',
      cloudbaseEnvId: process.env.NUXT_PUBLIC_CLOUDBASE_ENV_ID ?? '',
      driveOrigin: process.env.NUXT_PUBLIC_DRIVE_ORIGIN ?? 'https://drive.yunle.fun',
      ssoClientId: process.env.NUXT_PUBLIC_SSO_CLIENT_ID ?? 'studio-web',
      ssoExchangeUrl: process.env.NUXT_PUBLIC_SSO_EXCHANGE_URL ?? 'https://api.yunle.fun/sso-ticket',
      ssoOrigin: process.env.NUXT_PUBLIC_SSO_ORIGIN ?? 'https://www.yunle.fun',
      ssoRedirectUri: process.env.NUXT_PUBLIC_SSO_REDIRECT_URI ?? 'https://studio.yunyoujun.cn/',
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
    imports: false,
    preset: 'node-server',
    routeRules: {
      '/api/**': {
        headers: {
          'cache-control': 'no-store',
        },
      },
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
