import { describe, expect, it, vi } from 'vitest'
import { STUDIO_DRIVE_SMALL_FILE_MAX_BYTES } from '../../shared/drive-upload'
import { createDriveUploadSession } from './drive-upload-session'

describe('drive upload recovery', () => {
  it('retries verification without uploading bytes again and preserves idempotency', async () => {
    const reserve = vi.fn().mockResolvedValue({ uploadId: 'upl_test', capability: { expiresAt: '2099-01-01T00:00:00Z' } })
    const transfer = vi.fn().mockResolvedValue(undefined)
    const complete = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({ assetId: 'itm_test', sha256: 'a'.repeat(64) })
    const upload = createDriveUploadSession({ reserve, transfer, complete }, vi.fn(), vi.fn())
    const file = new File(['bytes'], 'cover.png', { type: 'image/png' })
    await expect(upload(file)).rejects.toThrow('timeout')
    await expect(upload(file)).resolves.toHaveProperty('assetId', 'itm_test')
    expect(reserve).toHaveBeenCalledTimes(1)
    expect(transfer).toHaveBeenCalledTimes(1)
    expect(complete.mock.calls[1]).toEqual(complete.mock.calls[0])
    await upload(file)
    expect(complete).toHaveBeenCalledTimes(2)
  })
  it('rejects an unsupported large file before reserving space', async () => {
    const reserve = vi.fn()
    const upload = createDriveUploadSession({ reserve, transfer: vi.fn(), complete: vi.fn() }, vi.fn(), vi.fn())
    const file = new File([], 'master.mp4')
    Object.defineProperty(file, 'size', { value: STUDIO_DRIVE_SMALL_FILE_MAX_BYTES + 1 })
    await expect(upload(file)).rejects.toThrow('128 MiB')
    expect(reserve).not.toHaveBeenCalled()
  })
})
