import { describe, expect, it, vi } from 'vitest'
import { startBrowserDownload } from './browser-download'

describe('browser download', () => {
  it('loads the attachment in a temporary hidden frame without navigating Studio', () => {
    const frame = {
      hidden: false,
      remove: vi.fn(),
      src: '',
      title: '',
    }
    const append = vi.fn()
    const scheduleRemoval = vi.fn()

    const targetDocument = {
      body: { append },
      createElement: vi.fn(() => frame),
    } as unknown as Document

    startBrowserDownload('https://cos.example.test/private.zip?signature=secret', targetDocument, scheduleRemoval)

    expect(frame).toMatchObject({
      hidden: true,
      src: 'https://cos.example.test/private.zip?signature=secret',
      title: '归档下载',
    })
    expect(append).toHaveBeenCalledWith(frame)
    expect(scheduleRemoval).toHaveBeenCalledWith(expect.any(Function), 60_000)
    const cleanup = scheduleRemoval.mock.calls[0]?.[0]
    expect(cleanup).toBeTypeOf('function')
    cleanup?.()
    expect(frame.remove).toHaveBeenCalledOnce()
  })
})
