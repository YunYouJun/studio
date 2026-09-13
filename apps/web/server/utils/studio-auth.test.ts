import type { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isValidStudioAutomationToken } from '../../config/studio-automation'
import { requireStudioUser } from './studio-auth'

describe('studio automation token', () => {
  const token = 'studio-automation-token-with-at-least-32-characters'

  it('uses exact constant-time-compatible token matching', () => {
    expect(isValidStudioAutomationToken(token, token)).toBe(true)
    expect(isValidStudioAutomationToken(`${token}-wrong`, token)).toBe(false)
    expect(isValidStudioAutomationToken('', token)).toBe(false)
  })

  it('rejects weak server-side secrets', () => {
    expect(isValidStudioAutomationToken('short', 'short')).toBe(false)
  })
})

const sessionConfig = vi.hoisted(() => ({ studioStorageDriver: 'cloudbase', studioAllowedUserIds: 'owner-1' }))
vi.mock('#imports', () => ({ useRuntimeConfig: () => sessionConfig }))
afterEach(() => vi.unstubAllGlobals())

describe('studio session storage boundary', () => {
  it('clears a stale local identity before reading cloud data', async () => {
    vi.stubGlobal('requireUserSession', async () => ({ user: { uid: 'studio-local-user' } }))
    const clear = vi.fn()
    vi.stubGlobal('clearUserSession', clear)
    await expect(requireStudioUser({} as H3Event)).rejects.toMatchObject({ statusCode: 401 })
    expect(clear).toHaveBeenCalledOnce()
  })

  it('keeps the allowlisted owner session', async () => {
    vi.stubGlobal('requireUserSession', async () => ({ user: { uid: 'owner-1' } }))
    const clear = vi.fn()
    vi.stubGlobal('clearUserSession', clear)
    await expect(requireStudioUser({} as H3Event)).resolves.toMatchObject({ uid: 'owner-1' })
    expect(clear).not.toHaveBeenCalled()
  })
})
