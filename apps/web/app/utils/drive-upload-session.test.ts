import { describe, expect, it, vi } from 'vitest'
import { STUDIO_DRIVE_MAX_UPLOAD_BYTES } from '../../shared/drive-upload'
import { createDriveUploadSession } from './drive-upload-session'

describe('drive upload recovery', () => {
  it('retries regenerated archive bytes with a stable timestamp using the original reservation', async () => {
    const reserve = vi.fn().mockResolvedValue({ uploadId: 'upl_archive', capability: { expiresAt: '2099-01-01T00:00:00Z' } })
    const transfer = vi.fn().mockRejectedValueOnce(new Error('CORS blocked')).mockResolvedValue(undefined)
    const receipt = { assetId: 'itm_archive', sha256: 'a'.repeat(64) }
    const upload = createDriveUploadSession({ reserve, transfer, complete: vi.fn().mockResolvedValue(receipt) }, vi.fn(), vi.fn())
    const makeFile = () => new File(['{}'], 'archive.json', { type: 'application/json', lastModified: 0 })
    await expect(upload(makeFile(), receipt.sha256)).rejects.toThrow('CORS blocked')
    await expect(upload(makeFile(), receipt.sha256)).resolves.toEqual(receipt)
    expect(reserve).toHaveBeenCalledOnce()
    expect(transfer).toHaveBeenCalledTimes(2)
  })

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
    Object.defineProperty(file, 'size', { value: STUDIO_DRIVE_MAX_UPLOAD_BYTES + 1 })
    await expect(upload(file)).rejects.toThrow('COS')
    expect(reserve).not.toHaveBeenCalled()
  })
})

it('recovers a transferred file after reload without reserving or transferring again', async () => {
  const saved = { uploadId: 'upl_test', key: 'retry-key', name: 'cover.png', bytes: 5, savedAt: Date.now() }
  const checkpoint = { read: vi.fn(() => saved), write: vi.fn(), clear: vi.fn() }
  const file = new File(['bytes'], 'cover.png')
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  const transport = { reserve: vi.fn(), transfer: vi.fn(), complete: vi.fn().mockResolvedValue({ assetId: 'itm_test', sha256 }) }
  const upload = createDriveUploadSession(transport, vi.fn(), vi.fn(), checkpoint)
  await expect(upload(file)).resolves.toHaveProperty('sha256', sha256)
  expect(transport.reserve).not.toHaveBeenCalled()
  expect(transport.transfer).not.toHaveBeenCalled()
  expect(transport.complete).toHaveBeenCalledWith('upl_test', 'studio-complete-retry-key')
  expect(checkpoint.clear).toHaveBeenCalledOnce()
})

it('does not accept a different file with the same name and size on recovery', async () => {
  const checkpoint = {
    read: () => ({ uploadId: 'upl_test', key: 'retry-key', name: 'cover.png', bytes: 5, lastModified: 1, savedAt: Date.now() }),
    write: vi.fn(),
    clear: vi.fn(),
  }
  const upload = createDriveUploadSession({ reserve: vi.fn(), transfer: vi.fn(), complete: vi.fn().mockResolvedValue({ sha256: 'a'.repeat(64) }) }, vi.fn(), vi.fn(), checkpoint)
  await expect(upload(new File(['other'], 'cover.png'))).rejects.toThrow('原文件')
  expect(checkpoint.clear).not.toHaveBeenCalled()
})

it('renews the original reservation on transfer recovery and polls asynchronous verification', async () => {
  const file = new File(['bytes'], 'master.mp4', { lastModified: 123 })
  const checkpoint = { read: () => ({ uploadId: 'upl_saved', key: 'saved', name: file.name, bytes: file.size, lastModified: 123, savedAt: Date.now(), stage: 'uploading' as const }), write: vi.fn(), clear: vi.fn() }
  const reserve = vi.fn()
  const renew = vi.fn().mockResolvedValue({ uploadId: 'upl_saved', capability: { expiresAt: '2099-01-01T00:00:00Z' } })
  const receipt = { id: 'itm_saved', assetId: 'itm_saved', sha256: 'a'.repeat(64) }
  const status = vi.fn().mockResolvedValue({ status: 'ready', receipt })
  const transfer = vi.fn()
  const upload = createDriveUploadSession({ reserve, renew, transfer, complete: vi.fn().mockResolvedValue({ status: 'verifying' }), status, wait: vi.fn() }, vi.fn(), vi.fn(), checkpoint)
  await expect(upload(file)).resolves.toEqual(receipt)
  expect(reserve).not.toHaveBeenCalled()
  expect(renew).toHaveBeenCalledExactlyOnceWith('upl_saved')
  expect(transfer).toHaveBeenCalledOnce()
  expect(status).toHaveBeenCalledExactlyOnceWith('upl_saved')
})

it('persists the reserve replay key before a lost response, then reuses it after reload', async () => {
  let saved: ReturnType<import('../../shared/drive-upload').StudioDriveUploadCheckpointStore['read']>
  const checkpoint = { read: () => saved, write: (value: NonNullable<typeof saved>) => {
    saved = structuredClone(value)
  }, clear: vi.fn() }
  const file = new File(['bytes'], 'master.mp4', { lastModified: 123 })
  const reserve = vi.fn().mockRejectedValueOnce(new Error('lost response')).mockResolvedValue({ uploadId: 'upl_replayed', capability: { expiresAt: '2099-01-01T00:00:00Z' } })
  const transport = { reserve, transfer: vi.fn(), complete: vi.fn().mockResolvedValue({ id: 'itm', assetId: 'itm', sha256: 'a'.repeat(64) }) }
  await expect(createDriveUploadSession(transport, vi.fn(), vi.fn(), checkpoint)(file)).rejects.toThrow('lost response')
  expect(saved?.stage).toBe('reserving')
  await createDriveUploadSession(transport, vi.fn(), vi.fn(), checkpoint)(file)
  expect(reserve.mock.calls[0]?.[1]).toBe(reserve.mock.calls[1]?.[1])
})

it('restores verification without the file and never automatically retries a failed hash job', async () => {
  const checkpoint = { read: () => ({ uploadId: 'upl_saved', key: 'saved', name: 'master.mp4', bytes: 900, savedAt: Date.now(), stage: 'verifying' as const }), write: vi.fn(), clear: vi.fn() }
  const receipt = { assetId: 'itm_saved', id: 'itm_saved', sha256: 'a'.repeat(64) }
  const status = vi.fn().mockResolvedValue({ status: 'failed', retryable: true, errorCode: 'PROVIDER_ERROR' })
  const complete = vi.fn().mockResolvedValue({ status: 'ready', receipt })
  const transport = { status, complete, reserve: vi.fn(), transfer: vi.fn() }
  const session = createDriveUploadSession(transport, vi.fn(), vi.fn(), checkpoint)
  await expect(session.restore()).rejects.toThrow('手动重试')
  expect(complete).not.toHaveBeenCalled()
  await expect(session.restore(true)).resolves.toEqual(receipt)
  expect(transport.reserve).not.toHaveBeenCalled()
  expect(transport.transfer).not.toHaveBeenCalled()
})
