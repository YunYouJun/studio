import { describe, expect, it } from 'vitest'
import { resolveBilibiliVideoUrl } from './bilibili-publication'

describe('bilibili published video URL', () => {
  it('keeps the case-sensitive BV id and drops tracking parameters', () => {
    expect(resolveBilibiliVideoUrl('https://www.bilibili.com/video/BV1uemABCEwY/?share_source=copy')).toEqual({ contentId: 'BV1uemABCEwY', url: 'https://www.bilibili.com/video/BV1uemABCEwY' })
  })
  it.each(['https://member.bilibili.com/platform/upload/video/frame', 'https://bilibili.com.evil.test/video/BV1uemABCEwY', 'https://b23.tv/example', 'https://user@bilibili.com/video/BV1uemABCEwY', 'http://bilibili.com/video/BV1uemABCEwY', 'https://bilibili.com/video/BV1uemABCEwY/edit'])('rejects a non-canonical public video: %s', (url) => {
    expect(resolveBilibiliVideoUrl(url)).toBeUndefined()
  })
})
