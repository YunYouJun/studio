import { describe, expect, it } from 'vitest'
import { extractAuthorBeats } from './recording-script'

describe('extractAuthorBeats', () => {
  it('keeps exact author text and excludes voice direction and other speakers', () => {
    expect(extractAuthorBeats('# 脚本\n## 声音设计\n- 作者：自然\n### Beat 1 / 作者\n\n你好。\n\n第二段。\n### Beat 2 / 小云\n不要念我。\n### Beat 3 / 作者\n结束。\n## 发音备注\n不要念备注。')).toEqual([
      { title: 'Beat 1 / 作者', text: '你好。\n\n第二段。' },
      { title: 'Beat 3 / 作者', text: '结束。' },
    ])
  })
  it('does not guess an unlabelled speaker', () => {
    expect(extractAuthorBeats('### 开场\n你好\n### 小云 / 作者助理\n你好')).toEqual([])
  })
  it('handles CRLF, full-width separators and empty sections', () => {
    expect(extractAuthorBeats('### 开场 ／ 作者\r\n原文\r\n### 空 / 作者\r\n')).toEqual([{ title: '开场 ／ 作者', text: '原文' }])
  })
})
