import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { decodeGitHubAppPrivateKey } from './github-app-client'

describe('decodeGitHubAppPrivateKey', () => {
  const pem = '-----BEGIN RSA PRIVATE KEY-----\nexample\n-----END RSA PRIVATE KEY-----\n'

  it('decodes a single-line base64 value', () => {
    expect(decodeGitHubAppPrivateKey(`base64:${Buffer.from(pem).toString('base64')}`)).toBe(pem)
  })

  it('formats a compact PKCS#8 DER value as PEM', () => {
    const der = Buffer.from([0x30, 0x02, 0x01, 0x00])
    expect(decodeGitHubAppPrivateKey(`base64-pkcs8:${der.toString('base64')}`)).toBe(
      `-----BEGIN PRIVATE KEY-----\n${der.toString('base64')}\n-----END PRIVATE KEY-----\n`,
    )
  })

  it('keeps escaped-newline values compatible', () => {
    expect(decodeGitHubAppPrivateKey(pem.replace(/\n/gu, '\\n'))).toBe(pem)
  })

  it('rejects a base64 value that is not a private key', () => {
    expect(() => decodeGitHubAppPrivateKey(`base64:${Buffer.from('not a key').toString('base64')}`))
      .toThrow('GitHub App private key base64 payload is invalid')
  })

  it('rejects an invalid PKCS#8 DER payload', () => {
    expect(() => decodeGitHubAppPrivateKey(`base64-pkcs8:${Buffer.from('not a key').toString('base64')}`))
      .toThrow('GitHub App PKCS#8 private key payload is invalid')
  })
})
