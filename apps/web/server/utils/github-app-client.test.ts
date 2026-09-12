import { Buffer } from 'node:buffer'
import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { decodeGitHubAppPrivateKey, GitHubAppClient } from './github-app-client'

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

it('shares concurrent installation token requests and retries after failure', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  let tokenRequests = 0
  const fetch = vi.fn(async (url: string | URL | Request) => {
    if (String(url).endsWith('/access_tokens')) {
      tokenRequests++
      if (tokenRequests === 1)
        return new Response(JSON.stringify({ message: 'temporary failure' }), { status: 503 })
      return new Response(JSON.stringify({ token: 'test-token', expires_at: '2099-01-01T00:00:00Z' }))
    }
    return new Response(JSON.stringify({ sha: 'commit', tree: { sha: 'tree' } }))
  })
  const client = new GitHubAppClient({ appId: 'app', installationId: 'installation', privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), fetch })
  const failures = await Promise.allSettled([client.getCommit('owner/repo', 'a'), client.getCommit('owner/repo', 'b')])
  expect(failures.every(result => result.status === 'rejected')).toBe(true)
  expect(tokenRequests).toBe(1)
  await Promise.all([client.getCommit('owner/repo', 'a'), client.getCommit('owner/repo', 'b')])
  expect(tokenRequests).toBe(2)
})
