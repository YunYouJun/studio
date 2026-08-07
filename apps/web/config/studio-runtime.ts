interface StudioRuntimeOptions {
  appOrigin?: string
  devAuth?: string
  nodeEnvironment?: string
  sessionPassword?: string
}

interface StudioRuntimeDefaults {
  appOrigin: string
  devAuthEnabled: boolean
  production: boolean
  sessionPassword: string
}

interface StudioRequestOriginOptions {
  configuredOrigin: string
  devAuthEnabled: boolean
  requestOrigin: string
}

const LOCAL_APP_ORIGIN = 'http://localhost:3000'
const LOCAL_SESSION_PASSWORD = 'studio-local-development-session-password-only'
const PRODUCTION_APP_ORIGIN = 'https://studio.yunyoujun.cn'

export function isStudioLoopbackOrigin(origin: string): boolean {
  try {
    const hostname = new URL(origin).hostname
    return hostname === 'localhost' || hostname === '[::1]' || hostname.startsWith('127.')
  }
  catch {
    return false
  }
}

export function resolveStudioRuntimeDefaults(options: StudioRuntimeOptions): StudioRuntimeDefaults {
  const production = options.nodeEnvironment === 'production'

  return {
    appOrigin: options.appOrigin?.trim() || (production ? PRODUCTION_APP_ORIGIN : LOCAL_APP_ORIGIN),
    devAuthEnabled: !production && options.devAuth === 'true',
    production,
    sessionPassword: options.sessionPassword?.trim() || (production ? '' : LOCAL_SESSION_PASSWORD),
  }
}

export function resolveStudioRequestOrigin(options: StudioRequestOriginOptions): string {
  return options.devAuthEnabled && isStudioLoopbackOrigin(options.requestOrigin)
    ? options.requestOrigin
    : options.configuredOrigin
}
