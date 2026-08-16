import { describe, expect, it } from 'vitest'
import { buildXPublicationText, countXWeightedCharacters, isXPublicationTextValid } from './x'

describe('x publication text', () => {
  it('builds the approved body and normalized tags exactly once', () => {
    expect(buildXPublicationText({
      body: '中文正文\nhttps://example.com/long/path',
      tags: ['#opensource', 'aicoding'],
    })).toBe('中文正文\nhttps://example.com/long/path\n\n#opensource #aicoding')
  })

  it('uses CJK double weight and the transformed URL length', () => {
    expect(countXWeightedCharacters('中文 A https://example.com/long/path')).toBe(4 + 3 + 23)
  })

  it('enforces the 280 weighted character boundary', () => {
    expect(isXPublicationTextValid('a'.repeat(280))).toBe(true)
    expect(isXPublicationTextValid('中'.repeat(141))).toBe(false)
  })
})
