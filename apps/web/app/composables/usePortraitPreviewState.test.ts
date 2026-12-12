import { describe, expect, it } from 'vitest'
import { resolvePortraitQuerySource } from './usePortraitPreviewState'

describe('resolvePortraitQuerySource', () => {
  const sampleHash = 'a'.repeat(64)

  it('resolves a relative .studio video path into a portrait stream item', () => {
    const resolved = resolvePortraitQuerySource('.studio/videos/demo/out/9x16.mp4', [])
    expect(resolved).toMatchObject({
      category: 'render',
      kind: 'video',
      name: '9x16.mp4',
      url: '/api/portrait-preview/stream?path=.studio%2Fvideos%2Fdemo%2Fout%2F9x16.mp4',
    })
  })

  it('accepts verified same-origin Drive download URLs from Campaign video review', () => {
    const driveUrl = `/api/drive/items/asset_123/download?sha256=${sampleHash}`
    const resolved = resolvePortraitQuerySource(driveUrl, [], '抖音竖屏母版')
    expect(resolved).toMatchObject({
      category: 'render',
      kind: 'video',
      label: '抖音竖屏母版',
      url: driveUrl,
    })
  })

  it('rejects external URLs, arbitrary API routes and unverified hashes', () => {
    expect(resolvePortraitQuerySource('https://evil.example/video.mp4', [])).toBeNull()
    expect(resolvePortraitQuerySource('/api/drive/items/asset_123/download?sha256=short', [])).toBeNull()
    expect(resolvePortraitQuerySource('/api/campaigns/abc', [])).toBeNull()
  })
})
