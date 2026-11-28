import { describe, expect, it } from 'vitest'
import {
  isStudioLoopbackOrigin,
  resolveStudioRequestOrigin,
  resolveStudioRuntimeDefaults,
} from './studio-runtime'

describe('studio runtime defaults', () => {
  it('defaults to the local Studio origin', () => {
    const defaults = resolveStudioRuntimeDefaults({ nodeEnvironment: 'development' })

    expect(defaults).toEqual({
      appOrigin: 'http://localhost:3000',
      production: false,
    })
  })

  it('honors explicit loopback origins and ignores remote origins', () => {
    expect(resolveStudioRuntimeDefaults({
      appOrigin: 'http://127.0.0.1:3000',
      nodeEnvironment: 'development',
    }).appOrigin).toBe('http://127.0.0.1:3000')

    expect(resolveStudioRuntimeDefaults({
      appOrigin: 'https://studio.example.com',
      nodeEnvironment: 'production',
    })).toEqual({
      appOrigin: 'http://localhost:3000',
      production: true,
    })
  })
})

describe('studio request origin', () => {
  it('follows active loopback dev ports and rejects non-loopback origins', () => {
    expect(resolveStudioRequestOrigin({
      configuredOrigin: 'http://localhost:3000',
      requestOrigin: 'http://localhost:3002',
    })).toBe('http://localhost:3002')

    expect(resolveStudioRequestOrigin({
      configuredOrigin: 'http://localhost:3000',
      requestOrigin: 'http://192.168.1.20:3000',
    })).toBe('http://localhost:3000')

    expect(resolveStudioRequestOrigin({
      configuredOrigin: 'https://studio.example.com',
      requestOrigin: 'https://example.com',
    })).toBe('')

    expect(isStudioLoopbackOrigin('http://127.0.0.1:3000')).toBe(true)
    expect(isStudioLoopbackOrigin('http://[::1]:3000')).toBe(true)
    expect(isStudioLoopbackOrigin('https://example.com')).toBe(false)
  })
})
