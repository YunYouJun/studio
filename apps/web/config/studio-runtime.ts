interface StudioRuntimeOptions {
  appOrigin?: string
  devAuth?: string
  nodeEnvironment?: string
}

interface StudioRuntimeDefaults {
  appOrigin: string
  devAuthEnabled: boolean
  production: boolean
}

interface StudioRequestOriginOptions {
  configuredOrigin: string
  devAuthEnabled: boolean
  requestOrigin: string
}

const LOCAL_APP_ORIGIN = 'http://localhost:3000'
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
  }
}

export function resolveStudioRequestOrigin(options: StudioRequestOriginOptions): string {
  return options.devAuthEnabled && isStudioLoopbackOrigin(options.requestOrigin)
    ? options.requestOrigin
    : options.configuredOrigin
}
