import { describe, expect, it } from 'vitest'
import { isValidStudioAutomationToken } from '../../config/studio-automation'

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
