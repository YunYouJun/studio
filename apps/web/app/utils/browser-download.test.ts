import { describe, expect, it, vi } from 'vitest'
import { startBrowserDownload } from './browser-download'

describe('browser download', () => {
  it('starts the attachment in a separate context without navigating Studio', () => {
    const anchor = {
      click: vi.fn(),
      download: 'unset',
      href: '',
      rel: '',
      remove: vi.fn(),
      target: '',
    }
    const append = vi.fn()

    const targetDocument = {
      body: { append },
      createElement: vi.fn(() => anchor),
    } as unknown as Document

    startBrowserDownload('https://cos.example.test/private.zip?signature=secret', targetDocument)

    expect(anchor).toMatchObject({
      download: '',
      href: 'https://cos.example.test/private.zip?signature=secret',
      rel: 'noopener noreferrer',
      target: '_blank',
    })
    expect(append).toHaveBeenCalledWith(anchor)
    expect(anchor.click).toHaveBeenCalledOnce()
    expect(anchor.remove).toHaveBeenCalledOnce()
  })
})
