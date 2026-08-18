import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { verifyGitHubWebhookSignature } from './github-webhook'

describe('verifyGitHubWebhookSignature', () => {
  it('accepts only the exact SHA-256 HMAC', () => {
    const body = '{"ref":"refs/heads/main"}'
    const secret = 'studio-webhook-secret'
    const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`

    expect(verifyGitHubWebhookSignature(body, signature, secret)).toBe(true)
    expect(verifyGitHubWebhookSignature(`${body}\n`, signature, secret)).toBe(false)
    expect(verifyGitHubWebhookSignature(body, 'sha256=bad', secret)).toBe(false)
    expect(verifyGitHubWebhookSignature(body, signature, '')).toBe(false)
  })
})
