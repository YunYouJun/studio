import { describe, expect, it } from 'vitest'
import { validateCommitMessage } from './check-commit-msg.mjs'

describe('conventional commit message check', () => {
  it('accepts standard conventional commit headers and merge/revert headers', () => {
    expect(validateCommitMessage('feat(core): add campaign readiness helper')).toEqual({ valid: true })
    expect(validateCommitMessage('fix!: enforce xiaohongshu anti-diversion rule\n\n# comment')).toEqual({ valid: true })
    expect(validateCommitMessage('docs(studio): prune stale references')).toEqual({ valid: true })
    expect(validateCommitMessage('Merge pull request #12 from main')).toEqual({ valid: true })
    expect(validateCommitMessage('Revert "feat: experimental toggle"')).toEqual({ valid: true })
  })

  it('rejects empty or non-conventional commit headers', () => {
    expect(validateCommitMessage('')).toMatchObject({ valid: false })
    expect(validateCommitMessage('# comment only\n')).toMatchObject({ valid: false })
    expect(validateCommitMessage('update stuff')).toMatchObject({ valid: false })
    expect(validateCommitMessage('FEAT: uppercase type')).toMatchObject({ valid: false })
    expect(validateCommitMessage('feat(core):no-space')).toMatchObject({ valid: false })
  })
})
