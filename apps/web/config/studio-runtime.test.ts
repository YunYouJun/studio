import { describe, expect, it } from 'vitest'
import {
  isStudioLoopbackOrigin,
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

describe('studio loopback origin', () => {
  it('allows localhost and loopback addresses across development ports', () => {
    expect(isStudioLoopbackOrigin('http://localhost:3002')).toBe(true)
    expect(isStudioLoopbackOrigin('http://127.0.0.1:3000')).toBe(true)
    expect(isStudioLoopbackOrigin('http://[::1]:3000')).toBe(true)
  })

  it('rejects other addresses and hostnames', () => {
    expect(isStudioLoopbackOrigin('http://192.168.1.20:3000')).toBe(false)
    expect(isStudioLoopbackOrigin('https://127.example.com')).toBe(false)
    expect(isStudioLoopbackOrigin('https://example.com')).toBe(false)
  })
})
