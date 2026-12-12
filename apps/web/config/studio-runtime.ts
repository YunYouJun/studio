interface StudioRuntimeOptions {
  appOrigin?: string
  nodeEnvironment?: string
}

interface StudioRuntimeDefaults {
  appOrigin: string
  production: boolean
}

const LOCAL_APP_ORIGIN = 'http://localhost:3000'

export function isStudioLoopbackOrigin(origin: string): boolean {
  try {
    const hostname = new URL(origin).hostname
    return hostname === 'localhost' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/u.test(hostname)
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
