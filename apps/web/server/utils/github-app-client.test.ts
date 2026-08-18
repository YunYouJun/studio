import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { decodeGitHubAppPrivateKey } from './github-app-client'

describe('decodeGitHubAppPrivateKey', () => {
  const pem = '-----BEGIN RSA PRIVATE KEY-----\nexample\n-----END RSA PRIVATE KEY-----\n'

  it('decodes a single-line base64 value', () => {
    expect(decodeGitHubAppPrivateKey(`base64:${Buffer.from(pem).toString('base64')}`)).toBe(pem)
  })

  it('keeps escaped-newline values compatible', () => {
    expect(decodeGitHubAppPrivateKey(pem.replace(/\n/gu, '\\n'))).toBe(pem)
  })

  it('rejects a base64 value that is not a private key', () => {
    expect(() => decodeGitHubAppPrivateKey(`base64:${Buffer.from('not a key').toString('base64')}`))
      .toThrow('GitHub App private key base64 payload is invalid')
  })
})
