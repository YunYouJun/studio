import { describe, expect, it } from 'vitest'
import {
  isStudioAllowedUser,
  parseStudioAllowedUserIds,
} from './studio-allowlist'

describe('studio personal allowlist', () => {
  it('normalizes comma-separated CloudBase user IDs', () => {
    expect(parseStudioAllowedUserIds(' owner-1,owner-2, owner-1 ,,')).toEqual([
      'owner-1',
      'owner-2',
    ])
  })

  it('fails closed when the configured owner is absent', () => {
    expect(isStudioAllowedUser('owner-1', [])).toBe(false)
    expect(isStudioAllowedUser('intruder', ['owner-1'])).toBe(false)
    expect(isStudioAllowedUser('owner-1', ['owner-1'])).toBe(true)
  })
})
