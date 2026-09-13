import { describe, expect, it } from 'vitest'
import { createCoverEditorUrl } from './cover-project-links'

describe('cover project editor links', () => {
  it('opens the Everything Generator cover editor with a project reference', () => {
    expect(createCoverEditorUrl(
      'https://dao.yunle.fun',
      'https://drive.yunle.fun/covers/studio/cover.json',
    )).toBe('https://dao.yunle.fun/cover?projectRef=https%3A%2F%2Fdrive.yunle.fun%2Fcovers%2Fstudio%2Fcover.json')
  })

  it('opens the editor without auto-import when no project reference exists', () => {
    expect(createCoverEditorUrl('https://dao.yunle.fun/', '')).toBe('https://dao.yunle.fun/cover')
  })
})

it('opens the selected publication platform and maps WeChat Channels explicitly', () => {
  expect(new URL(createCoverEditorUrl('https://dao.yunle.fun', 'https://example.com/cover.json', 'bilibili')).searchParams.get('platform')).toBe('bilibili')
  expect(new URL(createCoverEditorUrl('https://dao.yunle.fun', undefined, 'wechat_channels')).searchParams.get('platform')).toBe('wechat-channels')
  expect(new URL(createCoverEditorUrl('https://dao.yunle.fun', undefined, 'x')).searchParams.has('platform')).toBe(false)
})
