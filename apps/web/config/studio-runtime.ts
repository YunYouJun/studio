interface StudioRuntimeOptions {
  appOrigin?: string
  nodeEnvironment?: string
}

interface StudioRuntimeDefaults {
  appOrigin: string
  production: boolean
}

interface StudioRequestOriginOptions {
  configuredOrigin: string
  requestOrigin: string
}

const LOCAL_APP_ORIGIN = 'http://localhost:3000'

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
  const configured = options.appOrigin?.trim() || ''

  return {
    appOrigin: isStudioLoopbackOrigin(configured) ? configured : LOCAL_APP_ORIGIN,
    production: options.nodeEnvironment === 'production',
  }
}

export function resolveStudioRequestOrigin(options: StudioRequestOriginOptions): string {
  if (isStudioLoopbackOrigin(options.requestOrigin))
    return options.requestOrigin
  return isStudioLoopbackOrigin(options.configuredOrigin) ? options.configuredOrigin : ''
}
