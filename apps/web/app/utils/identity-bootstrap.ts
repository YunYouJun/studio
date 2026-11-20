import type {
  SsoAuthorizationResult,
  SsoIdentityAdoptionAuth,
} from '@yunlefun/sso/browser'
import { startSsoRedirect } from '@yunlefun/sso'
import {
  adoptSsoIdentityProof,
  requestHostSsoAuthorization,
} from '@yunlefun/sso/browser'

interface SimpleStorage {
  getItem: (key: string) => Promise<string | null>
  getItemSync: (key: string) => string | null
  removeItem: (key: string) => Promise<void>
  removeItemSync: (key: string) => void
  setItem: (key: string, value: string) => Promise<void>
  setItemSync: (key: string, value: string) => void
}

export interface StudioSsoClientConfig {
  cloudbaseEnvId: string
  ssoClientId: string
  ssoExchangeUrl: string
  ssoOrigin: string
  ssoRedirectUri: string
}

interface TransientAuth {
  auth: SsoIdentityAdoptionAuth & {
    signOut: () => Promise<unknown>
  }
}

interface ExchangeDependencies {
  createAuth?: () => Promise<TransientAuth>
  fetch?: typeof globalThis.fetch
}

interface BootstrapDependencies {
  requestAuthorization?: typeof requestHostSsoAuthorization
  startRedirect?: typeof startSsoRedirect
}

export async function bootstrapStudioSessionFromHost(
  config: StudioSsoClientConfig,
  dependencies: BootstrapDependencies = {},
): Promise<boolean> {
  const requestAuthorization = dependencies.requestAuthorization ?? requestHostSsoAuthorization
  const authorization = await requestAuthorization({
    clientId: config.ssoClientId,
    redirectUri: config.ssoRedirectUri,
    scope: ['identity:bootstrap'],
    ssoOrigin: config.ssoOrigin,
  })
  if (!authorization) {
    const startRedirect = dependencies.startRedirect ?? startSsoRedirect
    await startRedirect({
      clientId: config.ssoClientId,
      redirectUri: config.ssoRedirectUri,
      scope: ['identity:bootstrap'],
      ssoOrigin: config.ssoOrigin,
    })
    return false
  }

  await exchangeStudioAuthorization(authorization, config)
  return true
}

export async function exchangeStudioAuthorization(
  authorization: SsoAuthorizationResult,
  config: Pick<StudioSsoClientConfig, 'cloudbaseEnvId' | 'ssoExchangeUrl'>,
  dependencies: ExchangeDependencies = {},
): Promise<void> {
  const fetcher = dependencies.fetch ?? globalThis.fetch
  const { auth } = dependencies.createAuth
    ? await dependencies.createAuth()
    : await createTransientAuth(config.cloudbaseEnvId)

  try {
    const proof = await adoptSsoIdentityProof(auth, authorization, {
      exchangeUrl: config.ssoExchangeUrl,
      fetch: fetcher,
    })
    const response = await fetcher('/api/session/login', {
      body: JSON.stringify(proof),
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null)
      throw new Error(readBffMessage(payload) ?? 'Studio session exchange failed')
    }
  }
  finally {
    await auth.signOut().catch(() => undefined)
  }
}

async function createTransientAuth(cloudbaseEnvId: string): Promise<TransientAuth> {
  if (!cloudbaseEnvId)
    throw new Error('Studio CloudBase environment is not configured')

  const [{ default: cloudbase }, { registerAuth }] = await Promise.all([
    import('@cloudbase/js-sdk/app'),
    import('@cloudbase/js-sdk/auth'),
  ])
  registerAuth(cloudbase)
  const storage = createMemoryStorage()
  const app = cloudbase.init({
    auth: { detectSessionInUrl: false, storage },
    env: cloudbaseEnvId,
    region: 'ap-shanghai',
  } as unknown as Parameters<typeof cloudbase.init>[0])

  const auth = app.auth({
    persistence: 'none',
    storage,
  } as unknown as Parameters<typeof app.auth>[0])
  return {
    auth: {
      async getSession() {
        const { data, error } = await auth.getSession()
        return { data: { session: data?.session ?? undefined }, error }
      },
      signInWithCustomTicket: getTicket => auth.signInWithCustomTicket(getTicket),
      signOut: () => auth.signOut(),
    },
  }
}

function createMemoryStorage(): SimpleStorage {
  const values = new Map<string, string>()
  return {
    async getItem(key) { return values.get(key) ?? null },
    getItemSync: key => values.get(key) ?? null,
    async removeItem(key) { values.delete(key) },
    removeItemSync: key => void values.delete(key),
    async setItem(key, value) { values.set(key, value) },
    setItemSync: (key, value) => void values.set(key, value),
  }
}

function readBffMessage(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined

  const record = value as Record<string, unknown>
  return typeof record.statusMessage === 'string'
    ? record.statusMessage
    : typeof record.message === 'string' ? record.message : undefined
}
