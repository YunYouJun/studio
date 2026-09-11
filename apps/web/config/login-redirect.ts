const RETURN_PATH_KEY = 'yunyoujun-studio:login-return-path'
const RETURN_PATH_MAX_AGE = 30 * 60 * 1000

export function resolveLoginRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || (value.includes('\\') || Array.from(value).some(character => character.charCodeAt(0) <= 32)))
    return '/'
  try {
    const url = new URL(value, 'https://studio.invalid')
    const path = decodeURIComponent(url.pathname)
    if (url.origin !== 'https://studio.invalid' || path.startsWith('//') || path.includes('\\') || /^\/(?:login|api)(?:\/|$)/u.test(path))
      return '/'
    return `${url.pathname}${url.search}${url.hash}`
  }
  catch {
    return '/'
  }
}

export function rememberLoginRedirect(storage: Pick<Storage, 'setItem'>, value: unknown, now = Date.now()): void {
  try {
    storage.setItem(RETURN_PATH_KEY, JSON.stringify({ path: resolveLoginRedirect(value), at: now }))
  }
  catch {
    // Storage may be disabled; authentication should still succeed.
  }
}

export function consumeLoginRedirect(storage: Pick<Storage, 'getItem' | 'removeItem'>, now = Date.now()): string {
  try {
    const raw = storage.getItem(RETURN_PATH_KEY)
    storage.removeItem(RETURN_PATH_KEY)
    const saved = JSON.parse(raw || 'null')
    if (!saved || typeof saved.at !== 'number' || now < saved.at || now - saved.at > RETURN_PATH_MAX_AGE)
      return '/'
    return resolveLoginRedirect(saved.path)
  }
  catch {
    return '/'
  }
}
