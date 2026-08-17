import { describe, expect, it } from 'vitest'
import { parseMarkdownPreview } from './markdown-preview'

describe('markdown publication preview', () => {
  it('creates safe structured blocks while retaining links and images', () => {
    expect(parseMarkdownPreview(`## 标题

正文包含 **重点** 和 [项目链接](https://example.com)。

- 第一项
- 第二项

![示意图](https://cos.yunle.fun/example.webp)_图片说明_

\`\`\`ts
const answer = 42
\`\`\``)).toEqual([
      { kind: 'heading', level: 2, tokens: [{ kind: 'text', text: '标题' }] },
      {
        kind: 'paragraph',
        tokens: [
          { kind: 'text', text: '正文包含 ' },
          { kind: 'strong', text: '重点' },
          { kind: 'text', text: ' 和 ' },
          { href: 'https://example.com', kind: 'link', text: '项目链接' },
          { kind: 'text', text: '。' },
        ],
      },
      { items: [[{ kind: 'text', text: '第一项' }], [{ kind: 'text', text: '第二项' }]], kind: 'list', ordered: false },
      { alt: '示意图', caption: '图片说明', kind: 'image', src: 'https://cos.yunle.fun/example.webp' },
      { code: 'const answer = 42', kind: 'code', language: 'ts' },
    ])
  })
})
