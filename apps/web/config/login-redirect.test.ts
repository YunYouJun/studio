import { describe, expect, it } from 'vitest'
import { consumeLoginRedirect, rememberLoginRedirect, resolveLoginRedirect } from './login-redirect'

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

describe('login return destination', () => {
  it('preserves a campaign tab and anchor across a one-time redirect', () => {
    const storage = memoryStorage()
    const path = '/campaigns/ak-ui?tab=publications#bilibili'
    rememberLoginRedirect(storage, path, 1000)
    expect(consumeLoginRedirect(storage, 2000)).toBe(path)
    expect(consumeLoginRedirect(storage, 2001)).toBe('/')
  })

  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/%2f%2fevil.test', '/%5cevil.test', '/login?redirect=/login', '/api/session/logout', '/%6cogin', '/bad%ZZ', '/\nevil', ['//evil.test'], undefined])('rejects unsafe or looping destination %j', (value) => {
    expect(resolveLoginRedirect(value)).toBe('/')
  })

  it('expires stale and future-dated return paths', () => {
    const storage = memoryStorage()
    rememberLoginRedirect(storage, '/campaigns/old', 1000)
    expect(consumeLoginRedirect(storage, 1000 + 31 * 60 * 1000)).toBe('/')
    rememberLoginRedirect(storage, '/campaigns/future', 5000)
    expect(consumeLoginRedirect(storage, 4000)).toBe('/')
  })

  it('does not prevent authentication when storage is unavailable', () => {
    const storage = {
      getItem: () => { throw new Error('storage disabled') },
      setItem: () => { throw new Error('storage disabled') },
      removeItem: () => { throw new Error('storage disabled') },
    }
    expect(() => rememberLoginRedirect(storage, '/campaigns/ak-ui')).not.toThrow()
    expect(consumeLoginRedirect(storage)).toBe('/')
  })
})
