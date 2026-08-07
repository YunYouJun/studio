import { describe, expect, it } from 'vitest'
import {
  isStudioLoopbackOrigin,
  resolveStudioRequestOrigin,
  resolveStudioRuntimeDefaults,
} from './studio-runtime'

describe('studio runtime defaults', () => {
  it('keeps development authentication opt-in', () => {
    const defaults = resolveStudioRuntimeDefaults({ nodeEnvironment: 'development' })

    expect(defaults).toMatchObject({
      appOrigin: 'http://localhost:3000',
      devAuthEnabled: false,
      production: false,
    })
    expect(defaults.sessionPassword.length).toBeGreaterThanOrEqual(32)
  })

  it('allows developers to enable the local session flow explicitly', () => {
    expect(resolveStudioRuntimeDefaults({
      devAuth: 'true',
      nodeEnvironment: 'development',
    }).devAuthEnabled).toBe(true)
  })

  it('honors explicit local origins and session passwords', () => {
    expect(resolveStudioRuntimeDefaults({
      appOrigin: 'http://127.0.0.1:3000',
      nodeEnvironment: 'development',
      sessionPassword: 'custom-development-session-password-value',
    })).toMatchObject({
      appOrigin: 'http://127.0.0.1:3000',
      sessionPassword: 'custom-development-session-password-value',
    })
  })

  it('never enables development authentication in production', () => {
    expect(resolveStudioRuntimeDefaults({
      devAuth: 'true',
      nodeEnvironment: 'production',
    })).toEqual({
      appOrigin: 'https://studio.yunyoujun.cn',
      devAuthEnabled: false,
      production: true,
      sessionPassword: '',
    })
  })
})

describe('studio request origin', () => {
  it('follows the active dev server port for local sessions', () => {
    expect(resolveStudioRequestOrigin({
      configuredOrigin: 'http://localhost:3000',
      devAuthEnabled: true,
      requestOrigin: 'http://localhost:3002',
    })).toBe('http://localhost:3002')
  })

  it('keeps the configured exact origin outside local sessions', () => {
    expect(resolveStudioRequestOrigin({
      configuredOrigin: 'https://studio.yunyoujun.cn',
      devAuthEnabled: false,
      requestOrigin: 'https://untrusted.example.com',
    })).toBe('https://studio.yunyoujun.cn')
  })

  it('rejects dynamic origins that are not loopback addresses', () => {
    expect(resolveStudioRequestOrigin({
      configuredOrigin: 'http://localhost:3000',
      devAuthEnabled: true,
      requestOrigin: 'http://192.168.1.20:3000',
    })).toBe('http://localhost:3000')
    expect(isStudioLoopbackOrigin('http://127.0.0.1:3000')).toBe(true)
    expect(isStudioLoopbackOrigin('http://[::1]:3000')).toBe(true)
    expect(isStudioLoopbackOrigin('https://example.com')).toBe(false)
  })
})
