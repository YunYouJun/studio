import { describe, expect, it } from 'vitest'
import { createCloudStackEditorUrl, parseBlogFrontmatter, readBlogMarkdownSource } from './blog-markdown-source'

const REVISION = 'a'.repeat(40)

describe('blog Markdown source', () => {
  it('extracts article fields without keeping frontmatter or the excerpt marker', () => {
    const parsed = parseBlogFrontmatter(`---
title: "一篇文章"
description: 分享摘要
tags:
  - Studio
  - 微信
---

## 开始

正文。

<!-- more -->

后续。`)

    expect(parsed.values).toEqual({
      description: '分享摘要',
      tags: ['Studio', '微信'],
      title: '一篇文章',
    })
    expect(parsed.body).toBe('## 开始\n\n正文。\n\n\n\n后续。')
  })

  it('creates the supported Cloud Stack repository and path deep link', () => {
    expect(createCloudStackEditorUrl('https://cms.yunle.fun', {
      path: 'pages/_drafts/studio.md',
      repository: 'YunYouJun/yunyoujun.github.io',
    })).toBe('https://cms.yunle.fun/?repository=YunYouJun%2Fyunyoujun.github.io&path=pages%2F_drafts%2Fstudio.md')
  })

  it('pins the imported source to the resolved GitHub revision', async () => {
    const responses = [
      new Response(`<feed><entry><id>tag:github.com,2008:Grit::Commit/${REVISION}</id></entry></feed>`, { status: 200 }),
      new Response(`---
title: Studio 发布流
tags: [Studio, 微信]
---

## 一份正文

博客和公众号共用同一份 Markdown。`, { status: 200 }),
    ]
    const fetch = async () => responses.shift()!

    const result = await readBlogMarkdownSource({
      branch: 'valaxy',
      path: 'pages/_drafts/studio.md',
      repository: 'YunYouJun/yunyoujun.github.io',
    }, {
      cloudStackOrigin: 'https://cms.yunle.fun',
      fetch: fetch as typeof globalThis.fetch,
    })

    expect(result).toMatchObject({
      artifactRef: `https://github.com/YunYouJun/yunyoujun.github.io/blob/${REVISION}/pages/_drafts/studio.md`,
      body: '## 一份正文\n\n博客和公众号共用同一份 Markdown。',
      source: {
        branch: 'valaxy',
        contentHash: expect.stringMatching(/^[a-f\d]{64}$/u),
        path: 'pages/_drafts/studio.md',
        provider: 'github',
        repository: 'YunYouJun/yunyoujun.github.io',
        revision: REVISION,
      },
      tags: ['Studio', '微信'],
      title: 'Studio 发布流',
    })
  })
})
